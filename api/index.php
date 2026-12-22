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

/** Freno contra abusos: como máximo $max envíos por hora desde una misma conexión. Se llama dentro de with_lock. */
function rate_limit(string $name, int $max): void {
  $who = hash('sha256', (string) ($_SERVER['REMOTE_ADDR'] ?? ''));
  $rate = [];
  foreach (load($name, []) as $k => $times) {
    $times = array_values(array_filter($times, function ($t) { return $t > time() - 3600; }));
    if ($times) $rate[$k] = $times;
  }
  if (count($rate[$who] ?? []) >= $max) fail('Too many requests. Please try again later.', 429);
  $rate[$who][] = time();
  save($name, $rate);
}
/** Extensión de una foto subida, si de verdad es una imagen permitida y no pesa demasiado. */
function photo_ext(array $f): string {
  if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) fail('The photo did not arrive');
  if ($f['size'] > 8 * 1024 * 1024) fail('The photo is larger than 8 MB', 413);
  $info = @getimagesize($f['tmp_name']);
  $ext = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'][$info[2] ?? 0] ?? null;
  if (!$ext) fail('That file is not a JPG, PNG or WebP photo');
  return $ext;
}
/** Guarda una foto en media/ con un nombre nuevo al azar y devuelve su ruta. */
function keep_photo(array $f): string {
  $ext = photo_ext($f);
  if (!is_dir(MEDIA)) {
    mkdir(MEDIA, 0755, true);
    file_put_contents(MEDIA . '/.htaccess', "<FilesMatch \"\\.(php|phtml|phar)$\">\n  Require all denied\n</FilesMatch>\n");
  }
  $name = bin2hex(random_bytes(8)) . ".$ext";
  if (!move_uploaded_file($f['tmp_name'], MEDIA . "/$name")) fail('Could not save the photo. Check the permissions of the media folder.', 500);
  return "media/$name";
}
/** Aviso por correo al administrador, si dejó una dirección en Ajustes. */
function notify(string $subject, string $text, string $reply = ''): void {
  $to = load('settings', [])['email'] ?? '';
  if ($to === '') return;
  $host = preg_replace('/[^a-z0-9.\-]/i', '', (string) ($_SERVER['SERVER_NAME'] ?? 'localhost'));
  @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $text,
    "From: Nikan Ka <no-reply@$host>\r\n" . ($reply !== '' ? "Reply-To: $reply\r\n" : '') . 'Content-Type: text/plain; charset=UTF-8');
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
    $voices = [];
    foreach (load('comments', []) as $c) {
      if ($c['status'] === 'approved' && count($voices) < 60) $voices[] = ['id' => $c['id'], 'at' => $c['at'], 'name' => $c['name'], 'text' => $c['text'], 'photos' => $c['photos']];
    }
    out(['content' => load('content'), 'busy' => $busy, 'comments' => $voices]);

  case 'comment': // la comunidad: nombre, unas palabras y hasta 4 fotos, sin cuenta; espera aprobación en el panel
    post_only();
    if (!$_POST) fail('The photos are too large for this server', 413); // PHP descarta todo el envío si supera post_max_size
    $c = [
      'id' => bin2hex(random_bytes(6)), 'at' => gmdate('c'), 'name' => str($_POST['name'] ?? '', 60), 'text' => str($_POST['text'] ?? '', 800),
      'lang' => ($_POST['lang'] ?? '') === 'es' ? 'es' : 'en', 'photos' => [], 'status' => 'new',
    ];
    if (str($_POST['website'] ?? '', 20) !== '' || (int) ($_POST['ms'] ?? 0) < 2500) out(['ok' => true, 'comment' => $c]); // bots: campo trampa o envío instantáneo
    if ($c['name'] === '' || strlen($c['text']) < 3) fail('Name or message is missing');
    $files = [];
    for ($i = 0; $i < 4; $i++) if (isset($_FILES["photo$i"]) && is_string($_FILES["photo$i"]['tmp_name'])) { photo_ext($_FILES["photo$i"]); $files[] = $_FILES["photo$i"]; }
    with_lock(function () use (&$c, $files) {
      $list = load('comments', []);
      $waiting = count(array_filter($list, function ($x) { return $x['status'] === 'new'; }));
      if ($waiting >= 200) fail('Too many messages are waiting for review. Please try again later.', 429);
      rate_limit('rate-comments', 4);
      foreach ($files as $f) $c['photos'][] = keep_photo($f);
      array_unshift($list, $c);
      save('comments', $list);
    });
    notify('New comment · Nikan Ká', "New comment waiting for your approval\n\n{$c['name']}\n\n{$c['text']}\n\nPhotos: " . count($c['photos']) . "\n");
    out(['ok' => true, 'comment' => $c]);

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
      rate_limit('rate', 5);
      $list = load('inquiries', []);
      array_unshift($list, $q);
      save('inquiries', array_slice($list, 0, 3000));
    });
    notify('New request · Nikan Ká',
      "New request from the website\n\n{$q['name']}\n{$q['email']}  {$q['phone']}\n{$q['arrival']} → {$q['departure']} · {$q['guests']} guests · {$q['kind']}\n\n{$q['message']}\n", $q['email']);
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
    out(['content' => load('content'), 'inquiries' => load('inquiries', []), 'calendar' => load('calendar', []), 'comments' => load('comments', []), 'settings' => load('settings', ['email' => ''])]);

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

  case 'comment-update':
    post_only(); need_admin();
    $b = body();
    if (!in_array($b['status'] ?? '', ['new', 'approved', 'hidden'], true)) fail('Invalid status');
    with_lock(function () use ($b) {
      $list = load('comments', []);
      foreach ($list as &$c) if ($c['id'] === ($b['id'] ?? '')) $c['status'] = $b['status'];
      unset($c);
      save('comments', $list);
    });
    out(['ok' => true]);

  case 'comment-delete': // borra también sus fotos
    post_only(); need_admin();
    $id = body()['id'] ?? '';
    with_lock(function () use ($id) {
      $keep = [];
      foreach (load('comments', []) as $c) {
        if ($c['id'] !== $id) { $keep[] = $c; continue; }
        foreach ($c['photos'] as $src) if (preg_match('~^media/([a-f0-9]{16}\.(?:jpg|png|webp))$~', $src, $m)) @unlink(MEDIA . '/' . $m[1]);
      }
      save('comments', $keep);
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
    if (!$f || !is_string($f['tmp_name'])) fail('The photo did not arrive');
    photo_ext($f);
    $size = getimagesize($f['tmp_name']);
    out(['src' => keep_photo($f), 'w' => $size[0], 'h' => $size[1]]);

  default:
    fail('Unknown route', 404);
}
