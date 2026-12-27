<?php
declare(strict_types=1);

const SESSION_IDLE_SECONDS = 1800;

ini_set('display_errors', '0');
ini_set('log_errors', '1');

final class AppError extends RuntimeException
{
    public function __construct(public readonly string $userMessage, public readonly string $kind = 'danger')
    {
        parent::__construct($userMessage);
    }
}

function db(): PDO
{
    static $connection = null;
    if ($connection instanceof PDO) return $connection;

    static $localConfig = null;
    if ($localConfig === null) {
        $localPath = __DIR__ . '/config.local.php';
        $localConfig = is_file($localPath) ? (require $localPath) : [];
        if (!is_array($localConfig)) $localConfig = [];
    }
    $setting = static fn (string $key, string $default): string => (getenv($key) ?: ($localConfig[$key] ?? $default));
    $host = $setting('DB_HOST', '127.0.0.1');
    $port = $setting('DB_PORT', '3306');
    $name = $setting('DB_NAME', 'dental_clinic');
    $user = $setting('DB_USER', 'root');
    $password = $setting('DB_PASSWORD', '');
    $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];
    $sslCa = $setting('DB_SSL_CA', '');
    if ($sslCa !== '') {
        $options[PDO::MYSQL_ATTR_SSL_CA] = $sslCa;
        $options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = true;
    }
    try {
        $connection = new PDO($dsn, $user, $password, $options);
    } catch (Throwable $error) {
        error_log('Dental clinic database connection failed: ' . $error->getMessage());
        throw new AppError('The clinic system is temporarily unavailable. Please try again later.');
    }
    return $connection;
}

final class DatabaseSessionHandler implements SessionHandlerInterface, SessionUpdateTimestampHandlerInterface
{
    public function open(string $path, string $name): bool { return true; }
    public function close(): bool { return true; }

    public function validateId(string $id): bool
    {
        try {
            $query = db()->prepare('SELECT 1 FROM sessions WHERE session_id = ? AND last_activity >= ? LIMIT 1');
            $query->execute([$id, time() - SESSION_IDLE_SECONDS]);
            return (bool) $query->fetchColumn();
        } catch (Throwable $error) {
            error_log('Dental clinic session validation failed: ' . $error->getMessage());
            return false;
        }
    }

    public function updateTimestamp(string $id, string $data): bool
    {
        try {
            $query = db()->prepare('UPDATE sessions SET last_activity = ? WHERE session_id = ?');
            $query->execute([time(), $id]);
            return true;
        } catch (Throwable $error) {
            error_log('Dental clinic session timestamp update failed: ' . $error->getMessage());
            return false;
        }
    }

    public function read(string $id): string|false
    {
        try {
            $query = db()->prepare('SELECT session_data FROM sessions WHERE session_id = ? AND last_activity >= ? LIMIT 1');
            $query->execute([$id, time() - SESSION_IDLE_SECONDS]);
            $data = $query->fetchColumn();
            return $data === false ? '' : (string) $data;
        } catch (Throwable $error) {
            error_log('Dental clinic session read failed: ' . $error->getMessage());
            return '';
        }
    }

    public function write(string $id, string $data): bool
    {
        try {
            $query = db()->prepare('INSERT INTO sessions (session_id, session_data, last_activity) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE session_data = VALUES(session_data), last_activity = VALUES(last_activity)');
            $query->execute([$id, $data, time()]);
            return true;
        } catch (Throwable $error) {
            error_log('Dental clinic session write failed: ' . $error->getMessage());
            return false;
        }
    }

    public function destroy(string $id): bool
    {
        try {
            $query = db()->prepare('DELETE FROM sessions WHERE session_id = ?');
            $query->execute([$id]);
            return true;
        } catch (Throwable $error) {
            error_log('Dental clinic session removal failed: ' . $error->getMessage());
            return false;
        }
    }

    public function gc(int $max_lifetime): int|false
    {
        try {
            $query = db()->prepare('DELETE FROM sessions WHERE last_activity < ?');
            $query->execute([time() - $max_lifetime]);
            return $query->rowCount();
        } catch (Throwable $error) {
            error_log('Dental clinic session cleanup failed: ' . $error->getMessage());
            return false;
        }
    }
}

ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');
ini_set('session.gc_maxlifetime', (string) SESSION_IDLE_SECONDS);
ini_set('session.gc_probability', '1');
ini_set('session.gc_divisor', '100');
$secureCookie = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || getenv('VERCEL') === '1';
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $secureCookie,
    'httponly' => true,
    'samesite' => 'Lax',
]);
if (getenv('SESSION_HANDLER') === 'database') {
    session_set_save_handler(new DatabaseSessionHandler(), true);
}
session_start();

if (isset($_SESSION['user_id']) && isset($_SESSION['last_activity']) && time() - (int) $_SESSION['last_activity'] > SESSION_IDLE_SECONDS) {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $cookie = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $cookie['path'], $cookie['domain'], $cookie['secure'], $cookie['httponly']);
    }
    session_destroy();
    session_start();
    session_regenerate_id(true);
    $_SESSION['flash'] = ['type' => 'warning', 'message' => 'Your session expired after 30 minutes of inactivity. Please sign in again.'];
}
$_SESSION['last_activity'] = time();

function h(mixed $value): string
{
    return htmlspecialchars((string) ($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function csrf_token(): string
{
    if (!isset($_SESSION['csrf_token'])) $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    return (string) $_SESSION['csrf_token'];
}

function require_csrf(): void
{
    $provided = $_POST['csrf_token'] ?? '';
    if (!is_string($provided) || !isset($_SESSION['csrf_token']) || !hash_equals((string) $_SESSION['csrf_token'], $provided)) {
        throw new AppError('Your form expired. Refresh the page and try again.');
    }
}

function flash(string $message, string $type = 'success'): void
{
    $_SESSION['flash'] = ['message' => $message, 'type' => $type];
}

function take_flash(): ?array
{
    $message = $_SESSION['flash'] ?? null;
    unset($_SESSION['flash']);
    return is_array($message) ? $message : null;
}

function go(string $page, array $query = []): never
{
    $url = '?page=' . rawurlencode($page);
    if ($query) $url .= '&' . http_build_query($query);
    header('Location: ' . $url, true, 303);
    exit;
}

function role_home(string $role): string
{
    return match ($role) {
        'receptionist' => 'reception',
        'dentist' => 'dentist',
        'cashier' => 'cashier',
        'admin' => 'admin',
        default => 'patient',
    };
}

function current_user(): ?array
{
    static $loaded = false;
    static $user = null;
    if ($loaded) return $user;
    $loaded = true;
    if (empty($_SESSION['user_id'])) return null;
    $statement = db()->prepare('SELECT user_id, full_name, email, phone, role, active FROM users WHERE user_id = ?');
    $statement->execute([(int) $_SESSION['user_id']]);
    $row = $statement->fetch();
    if (!$row || !(int) $row['active']) {
        $_SESSION = [];
        session_regenerate_id(true);
        return null;
    }
    $user = $row;
    return $user;
}

function require_role(array $allowed): array
{
    $user = current_user();
    if (!$user) {
        flash('Please sign in to continue.', 'warning');
        go('login');
    }
    if (!in_array($user['role'], $allowed, true)) {
        flash('You do not have permission to open that page.', 'danger');
        go(role_home($user['role']));
    }
    return $user;
}

function post_string(string $key, int $maxLength = 255): string
{
    $value = $_POST[$key] ?? '';
    if (!is_string($value)) throw new AppError('Enter valid form details.');
    $value = trim($value);
    if (text_length($value) > $maxLength) throw new AppError('One of the fields is too long.');
    return $value;
}

function text_length(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

function text_first_character(string $value): string
{
    return function_exists('mb_substr') ? mb_substr($value, 0, 1, 'UTF-8') : substr($value, 0, 1);
}

function money(float|int|string $value): string
{
    return number_format((float) $value, 2);
}

function appointment_status_label(string $status): string
{
    return ucwords(str_replace('_', ' ', $status));
}

function status_class(string $status): string
{
    return match ($status) {
        'confirmed', 'paid', 'completed', 'called' => 'success',
        'pending', 'partial', 'waiting', 'checked_in' => 'warning',
        'cancelled', 'skipped', 'refunded' => 'secondary',
        default => 'info',
    };
}
