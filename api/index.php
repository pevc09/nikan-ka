<?php
// Nikan Ká — servidor del panel de administración.
// Un solo archivo y sin base de datos: todo se guarda en api/data/ (textos, consultas, calendario)
// y las fotos subidas en media/. Requiere PHP 7.4 o superior.
declare(strict_types=1);

const DATA = __DIR__ . '/data';
const MEDIA = __DIR__ . '/../media';
// Cada archivo de datos empieza con esta línea: si alguien lo abre por URL, el servidor no muestra nada.
const GUARD = "<?php exit; ?>\n";

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
set_exception_handler(function () { out(['error' => 'Server error'], 500); });

// ───────────── utilidades ─────────────
function out($data, int $code = 200): void {
  http_response_code($code);
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function fail(string $msg, int $code = 400): void { out(['error' => $msg], $code); }
function post_only(): void { if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method not allowed', 405); }

function data_dir(): void {
  if (is_dir(DATA)) return;
  mkdir(DATA, 0755, true);
  file_put_contents(DATA . '/.htaccess', "Require all denied\n");
  file_put_contents(DATA . '/index.html', '');
}
function path(string $name): string { return DATA . "/$name.json.php"; }
function load(string $name, $default = null) {
  $f = path($name);
  if (!is_file($f)) return $default;
  $json = json_decode(substr((string) file_get_contents($f), strlen(GUARD)), true);
  return $json === null ? $default : $json;
}
function save(string $name, $value): void {
  data_dir();
  $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  if ($json === false || file_put_contents(path($name), GUARD . $json, LOCK_EX) === false) fail('Could not save. Check the permissions of the api/data folder.', 500);
}
/** Lee, cambia y guarda sin que dos peticiones simultáneas se pisen. */
function with_lock(callable $fn) {
  data_dir();
  $h = fopen(DATA . '/.lock', 'c');
  flock($h, LOCK_EX);
  try { return $fn(); } finally { flock($h, LOCK_UN); fclose($h); }
}

function body(): array {
  $raw = (string) file_get_contents('php://input');
  if (strlen($raw) > 1000000) fail('Too much content', 413);
  $json = json_decode($raw === '' ? '[]' : $raw, true);
  return is_array($json) ? $json : [];
}
function str($v, int $max): string {
  $s = is_scalar($v) ? trim((string) $v) : '';
  return function_exists('mb_substr') ? mb_substr($s, 0, $max) : substr($s, 0, $max);
}
function is_date($s): bool {
  return is_string($s) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) === 1
    && checkdate((int) substr($s, 5, 2), (int) substr($s, 8, 2), (int) substr($s, 0, 4));
}

// ───────────── sesión ─────────────
function session(): void {
  if (session_status() === PHP_SESSION_ACTIVE) return;
  $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
  session_name('nk_admin');
  session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
  session_start();
}
function authed(): bool {
  if (!isset($_COOKIE['nk_admin'])) return false;
  session();
  return !empty($_SESSION['admin']);
}
function need_admin(): void {
  if (!authed()) fail('Please sign in again', 401);
  if ($_SERVER['REQUEST_METHOD'] !== 'GET' && !hash_equals((string) ($_SESSION['csrf'] ?? ''), (string) ($_SERVER['HTTP_X_CSRF'] ?? ''))) fail('Invalid session', 403);
}
function start_admin(): void {
  session();
  session_regenerate_id(true);
  $_SESSION['admin'] = true;
  $_SESSION['csrf'] = bin2hex(random_bytes(16));
  out(['ok' => true, 'csrf' => $_SESSION['csrf']]);
}

// ───────────── rutas ─────────────
$auth = load('auth', []);
$statuses = ['new', 'replied', 'confirmed', 'declined'];

switch ($_GET['r'] ?? '') {

  // ── públicas ──
  case 'ping':
    $in = authed();
    out(['ok' => true, 'setup' => empty($auth['hash']), 'authed' => $in, 'csrf' => $in ? $_SESSION['csrf'] : '']);

  case 'public': // lo que el sitio necesita: textos y fotos, y las fechas ocupadas (sin nombres ni notas)
    $busy = [];
    foreach (load('calendar', []) as $e) $busy[] = ['from' => $e['from'], 'to' => $e['to']];
    out(['content' => load('content'), 'busy' => $busy]);

  case 'inquiry': // el formulario de «Solicitar estas fechas»
    post_only();
    $b = body();
    if (str($b['website'] ?? '', 20) !== '') out(['ok' => true]); // campo trampa: solo lo rellenan los bots
    $q = [
      'id' => bin2hex(random_bytes(6)), 'at' => gmdate('c'),
      'name' => str($b['name'] ?? '', 120), 'email' => str($b['email'] ?? '', 160), 'phone' => str($b['phone'] ?? '', 40),
      'arrival' => $b['arrival'] ?? '', 'departure' => $b['departure'] ?? '',
      'guests' => max(1, min(99, (int) ($b['guests'] ?? 1))), 'kind' => str($b['kind'] ?? '', 80),
      'message' => str($b['message'] ?? '', 2000), 'lang' => ($b['lang'] ?? '') === 'es' ? 'es' : 'en',
      'status' => 'new', 'note' => '',
    ];
    if ($q['name'] === '' || !filter_var($q['email'], FILTER_VALIDATE_EMAIL)) fail('Name or email is missing');
    if (!is_date($q['arrival']) || !is_date($q['departure']) || $q['departure'] <= $q['arrival']) fail('Invalid dates');
    with_lock(function () use ($q) {
      // freno contra abusos: 5 solicitudes por hora desde una misma conexión
      $who = hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? ''));
      $rate = [];
      foreach (load('rate', []) as $k => $times) {
        $times = array_values(array_filter($times, function ($t) { return $t > time() - 3600; }));
        if ($times) $rate[$k] = $times;
      }
      if (count($rate[$who] ?? []) >= 5) fail('Too many requests. Please try again later.', 429);
      $rate[$who][] = time();
      save('rate', $rate);
      $list = load('inquiries', []);
      array_unshift($list, $q);
      save('inquiries', array_slice($list, 0, 3000));
    });
    $to = load('settings', [])['email'] ?? '';
    if ($to !== '') { // aviso por correo al administrador
      $host = preg_replace('/[^a-z0-9.\-]/i', '', (string) ($_SERVER['SERVER_NAME'] ?? 'localhost'));
      $text = "New request from the website\n\n{$q['name']}\n{$q['email']}  {$q['phone']}\n{$q['arrival']} → {$q['departure']} · {$q['guests']} guests · {$q['kind']}\n\n{$q['message']}\n";
      @mail($to, '=?UTF-8?B?' . base64_encode('New request · Nikan Ká') . '?=', $text,
        "From: Nikan Ka <no-reply@$host>\r\nReply-To: {$q['email']}\r\nContent-Type: text/plain; charset=UTF-8");
    }
    out(['ok' => true]);

  // ── acceso ──
  case 'setup': // primera vez: crear la contraseña
    post_only();
    if (!empty($auth['hash'])) fail('The admin already has a password', 409);
    $pw = (string) (body()['password'] ?? '');
    if (strlen($pw) < 10) fail('The password needs at least 10 characters');
    save('auth', ['hash' => password_hash($pw, PASSWORD_DEFAULT)]);
    start_admin();

  case 'login':
    post_only();
    $pw = (string) (body()['password'] ?? '');
    $t = load('throttle', ['n' => 0, 'until' => 0]);
    if ($t['until'] > time()) fail('Too many attempts. Wait 15 minutes.', 429);
    if (empty($auth['hash']) || !password_verify($pw, $auth['hash'])) {
      $t['n']++;
      if ($t['n'] >= 5) $t = ['n' => 0, 'until' => time() + 900];
      save('throttle', $t);
      usleep(400000);
      fail('Wrong password', 401);
    }
    save('throttle', ['n' => 0, 'until' => 0]);
    start_admin();

  case 'logout':
    post_only(); need_admin();
    $_SESSION = [];
    session_destroy();
    out(['ok' => true]);

  // ── panel (requieren sesión) ──
  case 'state':
    need_admin();
    out(['content' => load('content'), 'inquiries' => load('inquiries', []), 'calendar' => load('calendar', []), 'settings' => load('settings', ['email' => ''])]);

  case 'content':
    post_only(); need_admin();
    $c = body()['content'] ?? null;
    if (!is_array($c)) fail('Invalid content');
    save('content', $c);
    out(['ok' => true]);

  case 'inquiry-update':
    post_only(); need_admin();
    $b = body();
    with_lock(function () use ($b, $statuses) {
      $list = load('inquiries', []);
      foreach ($list as &$q) {
        if ($q['id'] !== ($b['id'] ?? '')) continue;
        if (in_array($b['status'] ?? '', $statuses, true)) $q['status'] = $b['status'];
        if (isset($b['note'])) $q['note'] = str($b['note'], 2000);
      }
      unset($q);
      save('inquiries', $list);
    });
    out(['ok' => true]);

  case 'inquiry-delete':
    post_only(); need_admin();
    $id = body()['id'] ?? '';
    with_lock(function () use ($id) {
      save('inquiries', array_values(array_filter(load('inquiries', []), function ($q) use ($id) { return $q['id'] !== $id; })));
    });
    out(['ok' => true]);

  case 'calendar':
    post_only(); need_admin();
    $clean = [];
    foreach (array_slice((array) (body()['entries'] ?? []), 0, 2000) as $e) {
      if (!is_array($e) || !is_date($e['from'] ?? null) || !is_date($e['to'] ?? null) || $e['to'] <= $e['from']) continue;
      $clean[] = [
        'id' => preg_replace('/[^a-z0-9]/i', '', str($e['id'] ?? '', 24)) ?: bin2hex(random_bytes(6)),
        'from' => $e['from'], 'to' => $e['to'],
        'status' => in_array($e['status'] ?? '', ['booked', 'hold', 'blocked'], true) ? $e['status'] : 'booked',
        'label' => str($e['label'] ?? '', 120), 'inquiry' => str($e['inquiry'] ?? '', 24),
      ];
    }
    save('calendar', $clean);
    out(['ok' => true]);

  case 'settings':
    post_only(); need_admin();
    $email = str(body()['email'] ?? '', 160);
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('That email address is not valid');
    save('settings', ['email' => $email]);
    out(['ok' => true]);

  case 'password':
    post_only(); need_admin();
    $b = body();
    if (!password_verify((string) ($b['current'] ?? ''), $auth['hash'] ?? '')) fail('The current password does not match', 401);
    if (strlen((string) ($b['next'] ?? '')) < 10) fail('The new password needs at least 10 characters');
    save('auth', ['hash' => password_hash((string) $b['next'], PASSWORD_DEFAULT)]);
    out(['ok' => true]);

  case 'upload': // fotos: solo imágenes reales, con nombre nuevo al azar
    post_only(); need_admin();
    $f = $_FILES['file'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) fail('The photo did not arrive');
    if ($f['size'] > 8 * 1024 * 1024) fail('The photo is larger than 8 MB', 413);
    $info = @getimagesize($f['tmp_name']);
    $ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$info[2] ?? 0] ?? null;
    if (!$ext) fail('That file is not a JPG, PNG or WebP photo');
    if (!is_dir(MEDIA)) {
      mkdir(MEDIA, 0755, true);
      file_put_contents(MEDIA . '/.htaccess', "<FilesMatch \"\\.(php|phtml|phar)$\">\n  Require all denied\n</FilesMatch>\n");
    }
    $name = bin2hex(random_bytes(8)) . ".$ext";
    if (!move_uploaded_file($f['tmp_name'], MEDIA . "/$name")) fail('Could not save the photo. Check the permissions of the media folder.', 500);
    out(['src' => "media/$name", 'w' => $info[0], 'h' => $info[1]]);

  default:
    fail('Unknown route', 404);
}
