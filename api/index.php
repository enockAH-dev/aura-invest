<?php
declare(strict_types=1);
require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

/* ---------- Utilitaires ---------- */
function out(array $data, int $status = 200): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
// Longueur en caractères (accents compris), sans dépendre de l'extension mbstring
function ulen(string $s): int { return (int)preg_match_all('/./us', $s); }
function fail(string $msg, int $status = 400): never { out(['error' => $msg], $status); }

/* ---------- Base de données (création automatique) ---------- */
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $opts = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false];
    try {
        $pdo = new PDO('mysql:host=' . DB_HOST . ';charset=utf8mb4', DB_USER, DB_PASS, $opts);
    } catch (PDOException $e) {
        fail('Connexion MySQL impossible. Vérifie que WAMP est démarré (icône verte) et api/config.php.', 500);
    }
    $pdo->exec('CREATE DATABASE IF NOT EXISTS `' . DB_NAME . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    $pdo->exec('USE `' . DB_NAME . '`');
    $pdo->exec("CREATE TABLE IF NOT EXISTS users (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(120) NOT NULL UNIQUE,
        name VARCHAR(60) NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS scenarios (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        user_id INT UNSIGNED NOT NULL,
        name VARCHAR(80) NOT NULL,
        params TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_user (user_id),
        CONSTRAINT fk_scenarios_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $pdo->exec("CREATE TABLE IF NOT EXISTS login_attempts (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        ip VARCHAR(45) NOT NULL,
        kind VARCHAR(10) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_ip (ip, kind, created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    return $pdo;
}

/* ---------- Session ---------- */
session_set_cookie_params([
    'lifetime' => 30 * 86400,
    'path' => '/',
    'httponly' => true,
    'samesite' => 'Lax',
    'secure' => !empty($_SERVER['HTTPS']),
]);
session_name('aura_session');
session_start();

function currentUser(): ?array {
    if (empty($_SESSION['uid'])) return null;
    $st = db()->prepare('SELECT id, email, name FROM users WHERE id = ?');
    $st->execute([$_SESSION['uid']]);
    return $st->fetch() ?: null;
}
function requireUser(): array { return currentUser() ?? fail('Connexion requise.', 401); }

function rateLimit(string $kind, int $max, int $windowSec): void {
    $ip = $_SERVER['REMOTE_ADDR'] ?? '0';
    $st = db()->prepare("SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND kind = ? AND created_at > (NOW() - INTERVAL $windowSec SECOND)");
    $st->execute([$ip, $kind]);
    if ((int)$st->fetchColumn() >= $max) fail('Trop de tentatives. Réessaie dans quelques minutes.', 429);
    db()->prepare('INSERT INTO login_attempts (ip, kind) VALUES (?, ?)')->execute([$ip, $kind]);
}

/* ---------- Validation ---------- */
function validateParams(mixed $p): ?array {
    if (!is_array($p)) return null;
    $num = fn($v, $min, $max) => (is_int($v) || is_float($v)) && $v >= $min && $v <= $max ? $v + 0 : null;
    $clean = [
        'initial'      => $num($p['initial'] ?? null, 0, 1e9),
        'contribution' => $num($p['contribution'] ?? null, 0, 1e8),
        'rate'         => $num($p['rate'] ?? null, 0, 100),
        'years'        => $num($p['years'] ?? null, 1, 60),
        'compFreq'     => in_array($p['compFreq'] ?? null, [1, 4, 12, 365], true) ? $p['compFreq'] : null,
        'monthly'      => is_bool($p['monthly'] ?? null) ? $p['monthly'] : null,
        'stepUp'       => is_bool($p['stepUp'] ?? null) ? $p['stepUp'] : null,
        'inflation'    => is_bool($p['inflation'] ?? null) ? $p['inflation'] : null,
        'currency'     => in_array($p['currency'] ?? null, ['EUR', 'USD', 'XOF'], true) ? $p['currency'] : null,
    ];
    foreach ($clean as $v) if ($v === null) return null;
    return $clean;
}
function toScenario(array $r): array {
    return ['id' => (int)$r['id'], 'name' => $r['name'], 'params' => json_decode($r['params'], true), 'createdAt' => $r['created_at'], 'updatedAt' => $r['updated_at']];
}

/* ---------- Routage ---------- */
$method = $_SERVER['REQUEST_METHOD'];
$path = trim($_SERVER['PATH_INFO'] ?? '', '/');
$parts = $path === '' ? [] : explode('/', $path);
$body = [];
if (in_array($method, ['POST', 'PUT'], true)) {
    $raw = file_get_contents('php://input');
    $body = $raw === '' ? [] : json_decode($raw, true);
    if (!is_array($body)) fail('JSON invalide.');
}
$resource = $parts[0] ?? '';
$action = $parts[1] ?? '';

try {
    if ($resource === 'auth') {
        if ($action === 'register' && $method === 'POST') {
            rateLimit('register', 10, 3600);
            $name = trim((string)($body['name'] ?? ''));
            $email = strtolower(trim((string)($body['email'] ?? '')));
            $password = (string)($body['password'] ?? '');
            if (ulen($name) < 2 || ulen($name) > 60) fail('Le nom doit faire entre 2 et 60 caractères.');
            if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 120) fail('Adresse e-mail invalide.');
            if (strlen($password) < 8 || strlen($password) > 100) fail('Le mot de passe doit faire au moins 8 caractères.');
            $st = db()->prepare('SELECT 1 FROM users WHERE email = ?');
            $st->execute([$email]);
            if ($st->fetch()) fail('Un compte existe déjà avec cet e-mail.', 409);
            db()->prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)')
                ->execute([$email, $name, password_hash($password, PASSWORD_DEFAULT)]);
            session_regenerate_id(true);
            $_SESSION['uid'] = (int)db()->lastInsertId();
            out(['user' => ['id' => $_SESSION['uid'], 'email' => $email, 'name' => $name]], 201);
        }
        if ($action === 'login' && $method === 'POST') {
            rateLimit('login', 10, 900);
            $email = strtolower(trim((string)($body['email'] ?? '')));
            $st = db()->prepare('SELECT * FROM users WHERE email = ?');
            $st->execute([$email]);
            $u = $st->fetch();
            if (!$u || !password_verify((string)($body['password'] ?? ''), $u['password_hash'])) fail('E-mail ou mot de passe incorrect.', 401);
            session_regenerate_id(true);
            $_SESSION['uid'] = (int)$u['id'];
            out(['user' => ['id' => (int)$u['id'], 'email' => $u['email'], 'name' => $u['name']]]);
        }
        if ($action === 'logout' && $method === 'POST') {
            $_SESSION = [];
            session_destroy();
            out(['ok' => true]);
        }
        if ($action === 'me' && $method === 'GET') {
            out(['user' => currentUser()]);
        }
    }

    if ($resource === 'scenarios') {
        $user = requireUser();
        $id = isset($parts[1]) ? (int)$parts[1] : 0;

        if ($id === 0 && $method === 'GET') {
            $st = db()->prepare('SELECT * FROM scenarios WHERE user_id = ? ORDER BY updated_at DESC, id DESC');
            $st->execute([$user['id']]);
            out(['scenarios' => array_map('toScenario', $st->fetchAll())]);
        }
        if ($id === 0 && $method === 'POST') {
            $name = trim((string)($body['name'] ?? ''));
            $params = validateParams($body['params'] ?? null);
            if ($name === '' || ulen($name) > 80) fail('Donne un nom (80 caractères max).');
            if (!$params) fail('Paramètres invalides.');
            $st = db()->prepare('SELECT COUNT(*) FROM scenarios WHERE user_id = ?');
            $st->execute([$user['id']]);
            if ((int)$st->fetchColumn() >= 200) fail('Limite de 200 simulations atteinte.');
            db()->prepare('INSERT INTO scenarios (user_id, name, params) VALUES (?, ?, ?)')
                ->execute([$user['id'], $name, json_encode($params)]);
            $st = db()->prepare('SELECT * FROM scenarios WHERE id = ?');
            $st->execute([db()->lastInsertId()]);
            out(['scenario' => toScenario($st->fetch())], 201);
        }
        if ($id > 0) {
            $st = db()->prepare('SELECT * FROM scenarios WHERE id = ? AND user_id = ?');
            $st->execute([$id, $user['id']]);
            $row = $st->fetch();
            if (!$row) fail('Simulation introuvable.', 404);

            if ($method === 'PUT') {
                $name = array_key_exists('name', $body) ? trim((string)$body['name']) : $row['name'];
                $params = array_key_exists('params', $body) ? validateParams($body['params']) : json_decode($row['params'], true);
                if ($name === '' || ulen($name) > 80) fail('Nom invalide.');
                if (!$params) fail('Paramètres invalides.');
                db()->prepare('UPDATE scenarios SET name = ?, params = ? WHERE id = ?')->execute([$name, json_encode($params), $id]);
                $st = db()->prepare('SELECT * FROM scenarios WHERE id = ?');
                $st->execute([$id]);
                out(['scenario' => toScenario($st->fetch())]);
            }
            if ($method === 'DELETE') {
                db()->prepare('DELETE FROM scenarios WHERE id = ?')->execute([$id]);
                out(['ok' => true]);
            }
        }
    }
    fail('Route inconnue.', 404);
} catch (PDOException $e) {
    error_log($e->getMessage());
    fail('Erreur base de données.', 500);
}
