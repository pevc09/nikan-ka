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
date_default_timezone_set('America/Mexico_City'); // «hoy» es el del santuario, no el del hosting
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
function send_mail(string $to, string $subject, string $text, string $reply = ''): void {
  if ($to === '') return;
  $host = preg_replace('/[^a-z0-9.\-]/i', '', (string) ($_SERVER['SERVER_NAME'] ?? 'localhost'));
  @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', $text,
    "From: Nikan Ka <no-reply@$host>\r\n" . ($reply !== '' ? "Reply-To: $reply\r\n" : '') . 'Content-Type: text/plain; charset=UTF-8');
}
/** Aviso por correo al administrador, si dejó una dirección en Ajustes. */
function notify(string $subject, string $text, string $reply = ''): void { send_mail(settings()['email'], $subject, $text, $reply); }
function settings(): array { return load('settings', []) + ['email' => '', 'contact' => [], 'notice' => [], 'rates' => [], 'feed' => '', 'site' => '', 'autoReply' => true]; }

/** Página privada del huésped. La dirección del sitio se guarda cuando el administrador inicia sesión, no la dicta cada visita. */
function stay_link(array $q): string {
  $site = settings()['site'];
  return $site === '' ? '' : $site . 'stay.html#k=' . $q['key'];
}
/** Lo que ve el huésped: su solicitud sin las notas internas. */
function guest_view(array $q): array { unset($q['id'], $q['note'], $q['log'], $q['unread'], $q['ip']); return $q; }
/** Solicitud completa, aunque se haya guardado con una versión anterior del sitio. */
function full(array $q): array { return $q + ['type' => 'stay', 'key' => '', 'code' => '', 'event' => '', 'houses' => [], 'items' => [], 'flexible' => false, 'thread' => [], 'log' => [], 'quote' => null, 'paid' => '', 'unread' => false, 'phone' => '', 'note' => '', 'kind' => '', 'arrival' => '', 'departure' => '', 'guests' => 1]; }
/** Cambia una solicitud y la devuelve. $fn recibe la solicitud por referencia; $by es 'id' o 'key'. */
function change_inquiry(string $by, string $value, callable $fn): array {
  $found = null;
  with_lock(function () use ($by, $value, $fn, &$found) {
    $list = load('inquiries', []);
    foreach ($list as &$q) {
      if ($value === '' || !hash_equals((string) ($q[$by] ?? ''), $value)) continue;
      $q = full($q);
      $fn($q);
      $found = $q;
      break;
    }
    unset($q);
    if ($found) save('inquiries', $list);
  });
  if (!$found) fail('Not found', 404);
  return $found;
}
function houses($v): array { return array_values(array_intersect(['fuego', 'tierra', 'agua'], is_array($v) ? $v : [])); }
/** Cuántas personas caben: dos por habitación. Es la misma cuenta que capacity() en js/plan.js; sin casas, todo el santuario. */
function capacity(array $houses): int {
  $rooms = ['fuego' => 2, 'tierra' => 2, 'agua' => 4];
  return 2 * array_sum($houses ? array_intersect_key($rooms, array_flip($houses)) : $rooms);
}
/** ¿Chocan esas fechas y casas con el calendario? Sin casas, se trata del santuario entero. */
function taken(string $from, string $to, array $houses): bool {
  foreach (load('calendar', []) as $e) {
    $theirs = $e['houses'] ?? [];
    if ($e['from'] < $to && $from < $e['to'] && (!$theirs || !$houses || array_intersect($theirs, $houses))) return true;
  }
  return false;
}
function two($v, int $max): array { return ['en' => str($v['en'] ?? '', $max), 'es' => str($v['es'] ?? '', $max)]; }
function amount($v): float { return is_numeric($v) ? round(max(0, min(99999999, (float) $v)), 2) : 0.0; }
function currency($v): string { return in_array($v, ['USD', 'MXN', 'EUR', 'CAD'], true) ? $v : 'USD'; }
function https_url($v): string { $u = str($v, 500); return preg_match('~^https://[^\s"<>]+$~i', $u) ? $u : ''; }
function photo_src($v): string { $u = str($v, 200); return preg_match('~^(assets/img/[\w-]+\.webp|media/[a-f0-9]{16}\.(?:jpg|png|webp))$~', $u) ? $u : ''; }
/** Retiros visibles, con los lugares que quedan. */
function open_events(): array {
  $used = [];
  foreach (load('inquiries', []) as $q) if (($q['event'] ?? '') !== '' && $q['status'] === 'confirmed') $used[$q['event']] = ($used[$q['event']] ?? 0) + $q['guests'];
  $list = [];
  foreach (load('events', []) as $e) {
    if (!$e['live'] || $e['to'] <= date('Y-m-d')) continue;
    if (($e['type'] ?? '') === 'special' && ((($e['showFrom'] ?? '') !== '' && $e['showFrom'] > date('Y-m-d')) || (($e['showTo'] ?? '') !== '' && $e['showTo'] < date('Y-m-d')))) continue; // aún no se anuncia, o ya no
    $e['left'] = $e['spots'] ? max(0, $e['spots'] - ($used[$e['id']] ?? 0)) : null;
    unset($e['block']);
    $list[] = $e;
  }
  return $list;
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
  // Dirección real del sitio, para los enlaces de los correos.
  $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
  if (preg_match('/^[a-z0-9.\-]+(:\d+)?$/i', $host)) {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    save('settings', ['site' => ($https ? 'https' : 'http') . "://$host" . rtrim(str_replace('\\', '/', dirname((string) $_SERVER['SCRIPT_NAME'], 2)), '/') . '/'] + settings());
  }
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
    foreach (load('calendar', []) as $e) $busy[] = ['from' => $e['from'], 'to' => $e['to'], 'houses' => $e['houses'] ?? []];
    $voices = [];
    foreach (load('comments', []) as $c) {
      if ($c['status'] === 'approved' && count($voices) < 60) $voices[] = ['id' => $c['id'], 'at' => $c['at'], 'name' => $c['name'], 'text' => $c['text'], 'photos' => $c['photos']];
    }
    $s = settings();
    $rates = $s['rates'];
    $show = !empty($rates['show']);
    unset($rates['show']);
    out(['content' => load('content'), 'busy' => $busy, 'comments' => $voices, 'events' => open_events(), 'samples' => ($s['samples'] ?? true) !== false, 'contact' => (object) $s['contact'],
      'notice' => !empty($s['notice']['on']) ? two($s['notice'], 300) : null, 'rates' => $show ? $rates : null]);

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

  case 'inquiry': // una estancia, un lugar en un retiro o una pregunta
    post_only();
    $b = body();
    if (str($b['website'] ?? '', 20) !== '') out(['ok' => true]); // campo trampa: solo lo rellenan los bots
    $key = bin2hex(random_bytes(16));
    $code = 'NK-';
    for ($i = 0; $i < 10; $i += 2) $code .= 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[hexdec(substr($key, $i, 2)) % 32];
    $items = [];
    foreach (array_slice(is_array($b['items'] ?? null) ? $b['items'] : [], 0, 120) as $i) {
      if (!is_array($i) || !preg_match('/^[a-z]+:\w{1,20}$/', (string) ($i['id'] ?? '')) || !preg_match('/^\d{2}:\d{2}$/', (string) ($i['at'] ?? ''))) continue;
      $items[] = ['id' => $i['id'], 'day' => max(0, min(60, (int) ($i['day'] ?? 0))), 'at' => $i['at'], 'name' => two($i['name'] ?? [], 120), 'img' => photo_src($i['img'] ?? '')];
    }
    $q = full([
      'id' => bin2hex(random_bytes(6)), 'key' => $key, 'code' => $code, 'at' => gmdate('c'),
      'type' => in_array($b['type'] ?? '', ['event', 'question'], true) ? $b['type'] : 'stay',
      'name' => str($b['name'] ?? '', 120), 'email' => str($b['email'] ?? '', 160), 'phone' => str($b['phone'] ?? '', 40),
      'arrival' => $b['arrival'] ?? '', 'departure' => $b['departure'] ?? '',
      'guests' => max(1, min(99, (int) ($b['guests'] ?? 1))), 'kind' => str($b['kind'] ?? '', 120),
      'message' => str($b['message'] ?? '', 2000), 'lang' => ($b['lang'] ?? '') === 'es' ? 'es' : 'en',
      'houses' => houses($b['houses'] ?? []), 'items' => $items, 'flexible' => !empty($b['flexible']), 'status' => 'new',
    ]);
    if ($q['name'] === '' || !filter_var($q['email'], FILTER_VALIDATE_EMAIL)) fail('Name or email is missing');
    if ($q['type'] === 'question') {
      if (strlen($q['message']) < 3) fail('The question is missing');
      $q['arrival'] = $q['departure'] = $q['kind'] = '';
    } elseif ($q['type'] === 'event') { // las fechas y el nombre los pone el retiro, no el visitante
      $ev = null;
      foreach (open_events() as $e) if ($e['id'] === ($b['event'] ?? '')) $ev = $e;
      if (!$ev) fail('That retreat is no longer open', 409);
      if ($ev['left'] !== null && $q['guests'] > $ev['left']) fail('There are not enough places left', 409);
      $q = ['event' => $ev['id'], 'arrival' => $ev['from'], 'departure' => $ev['to'], 'kind' => $ev['title']['en']] + $q;
    } else {
      if (!is_date($q['arrival']) || !is_date($q['departure']) || $q['departure'] <= $q['arrival'] || $q['arrival'] < date('Y-m-d')) fail('Invalid dates');
      if (count($q['houses']) !== count((array) ($b['houses'] ?? []))) fail('That building does not exist'); // si no, pasaría por todo el santuario
      if ($q['guests'] > capacity($q['houses'])) fail('There is not enough room for that group');
      if (taken($q['arrival'], $q['departure'], $q['houses'])) fail('Those dates are taken', 409);
    }
    with_lock(function () use ($q) {
      rate_limit('rate', 5);
      $list = load('inquiries', []);
      array_unshift($list, $q);
      save('inquiries', array_slice($list, 0, 3000));
    });
    $plan = '';
    foreach ($q['items'] as $i) $plan .= 'Day ' . ($i['day'] + 1) . "  {$i['at']}  {$i['name']['en']}\n";
    notify("New request {$q['code']} · Nikan Ká", "New request from the website\n\n{$q['name']}\n{$q['email']}  {$q['phone']}\n"
      . ($q['arrival'] !== '' ? "{$q['arrival']} → {$q['departure']} · {$q['guests']} guests · {$q['kind']} · " . ($q['houses'] ? implode(', ', $q['houses']) : 'whole sanctuary') . "\n" : '')
      . "\n$plan\n{$q['message']}\n", $q['email']);
    $link = stay_link($q);
    if (settings()['autoReply'] && $link !== '') { // acuse de recibo; no repite nada que haya escrito el visitante
      $q['lang'] === 'es'
        ? send_mail($q['email'], "Recibimos tu solicitud {$q['code']} · Nikan Ká", "Hola:\n\nTu solicitud llegó a Nikan Ká. En esta página verás nuestra respuesta, y puedes escribirnos:\n$link\n\nGuárdala: es solo para ti.\n\nNikan Ká\n", settings()['email'])
        : send_mail($q['email'], "We have your request {$q['code']} · Nikan Ká", "Hello,\n\nYour request has reached Nikan Ká. On this page you will see our answer, and you can write to us:\n$link\n\nKeep it: it is only for you.\n\nNikan Ká\n", settings()['email']);
    }
    out(['ok' => true, 'key' => $q['key'], 'code' => $q['code']]);

  case 'stay': // la página del huésped, con su clave secreta
    $k = (string) ($_GET['k'] ?? '');
    foreach (load('inquiries', []) as $q) {
      if (strlen($k) === 32 && hash_equals((string) ($q['key'] ?? ''), $k)) out(['stay' => guest_view(full($q)), 'contact' => (object) settings()['contact']]);
    }
    fail('Not found', 404);

  case 'stay-action': // el huésped escribe o acepta su cotización
    post_only();
    $b = body();
    $text = str($b['text'] ?? '', 2000);
    $accept = ($b['action'] ?? '') === 'accept';
    if (!$accept && $text === '') fail('The message is empty');
    with_lock(function () { rate_limit('rate-stay', 20); });
    $q = change_inquiry('key', (string) ($b['k'] ?? ''), function (&$q) use ($accept, $text) {
      if ($accept) {
        if (!$q['quote'] || !empty($q['quote']['accepted'])) return;
        $q['quote']['accepted'] = gmdate('c');
        $q['log'][] = ['at' => gmdate('c'), 'what' => 'Guest accepted the quote'];
      } else {
        if (count($q['thread']) >= 200) fail('This conversation is full. Please write an email.', 429);
        $q['thread'][] = ['by' => 'guest', 'at' => gmdate('c'), 'text' => $text];
      }
      $q['unread'] = true;
    });
    notify("{$q['code']} · " . ($accept ? 'Quote accepted' : 'New message'), "{$q['name']}\n\n" . ($accept ? 'The guest accepted the quote.' : $text) . "\n", $q['email']);
    out(['stay' => guest_view($q)]);

  case 'subscribe': // boletín
    post_only();
    $b = body();
    $email = strtolower(str($b['email'] ?? '', 160));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) fail('That email address is not valid');
    with_lock(function () use ($email, $b) {
      rate_limit('rate-news', 5);
      $list = load('subscribers', []);
      if (in_array($email, array_column($list, 'email'), true)) return;
      array_unshift($list, ['id' => bin2hex(random_bytes(6)), 'email' => $email, 'lang' => ($b['lang'] ?? '') === 'es' ? 'es' : 'en', 'at' => gmdate('c')]);
      save('subscribers', array_slice($list, 0, 20000));
    });
    out(['ok' => true]);

  case 'ical': // calendario para suscribirse desde Google, Airbnb, etc. Solo fechas, sin nombres
    $feed = settings()['feed'];
    if ($feed === '' || !hash_equals($feed, (string) ($_GET['key'] ?? ''))) fail('Not found', 404);
    header('Content-Type: text/calendar; charset=utf-8');
    $ics = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Nikan Ka//Calendar//EN\r\n";
    foreach (load('calendar', []) as $e) {
      $ics .= "BEGIN:VEVENT\r\nUID:{$e['id']}@nikan-ka.com\r\nDTSTAMP:" . gmdate('Ymd\THis\Z') . "\r\nDTSTART;VALUE=DATE:" . str_replace('-', '', $e['from']) . "\r\nDTEND;VALUE=DATE:" . str_replace('-', '', $e['to'])
        . "\r\nSUMMARY:Nikan Ka" . (($e['houses'] ?? []) ? ' (' . implode(' + ', $e['houses']) . ')' : '') . "\r\nEND:VEVENT\r\n";
    }
    echo $ics . "END:VCALENDAR\r\n";
    exit;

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
    $s = settings();
    if ($s['feed'] === '') { $s['feed'] = bin2hex(random_bytes(16)); save('settings', $s); }
    out(['content' => load('content'), 'inquiries' => array_map('full', load('inquiries', [])), 'calendar' => load('calendar', []), 'comments' => load('comments', []),
      'events' => load('events', []), 'subscribers' => load('subscribers', []), 'history' => array_column(load('history', []), 'at'), 'settings' => $s]);

  case 'content': // publica y guarda la versión anterior
    post_only(); need_admin();
    $c = body()['content'] ?? null;
    $original = body()['original'] ?? null; // la primera vez, la versión anterior es la de fábrica
    if (!is_array($c)) fail('Invalid content');
    with_lock(function () use ($c, $original) {
      $old = load('content') ?: (is_array($original) ? $original : null);
      if ($old) save('history', array_slice(array_merge([['at' => gmdate('c'), 'content' => $old]], load('history', [])), 0, 10));
      save('content', $c);
    });
    out(['ok' => true]);

  case 'version':
    need_admin();
    foreach (load('history', []) as $v) if ($v['at'] === ($_GET['at'] ?? '')) out(['content' => $v['content']]);
    fail('That version no longer exists', 404);

  case 'inquiry-update':
    post_only(); need_admin();
    $b = body();
    $q = change_inquiry('id', (string) ($b['id'] ?? ''), function (&$q) use ($b, $statuses) {
      if (in_array($b['status'] ?? '', $statuses, true)) $q['status'] = $b['status'];
      if (isset($b['note'])) $q['note'] = str($b['note'], 2000);
      if (isset($b['unread'])) $q['unread'] = !empty($b['unread']);
      if (isset($b['paid'])) $q['paid'] = $b['paid'] ? gmdate('c') : '';
      if (array_key_exists('quote', $b)) {
        $c = $b['quote'];
        $lines = [];
        foreach (array_slice(is_array($c['lines'] ?? null) ? $c['lines'] : [], 0, 40) as $l) if (str($l['text'] ?? '', 160) !== '') $lines[] = ['text' => str($l['text'], 160), 'amount' => amount($l['amount'] ?? 0)];
        $q['quote'] = $lines ? ['lines' => $lines, 'total' => array_sum(array_column($lines, 'amount')), 'currency' => currency($c['currency'] ?? ''), 'deposit' => amount($c['deposit'] ?? 0),
          'note' => str($c['note'] ?? '', 1000), 'pay' => https_url($c['pay'] ?? ''), 'at' => gmdate('c'), 'accepted' => is_string($c['accepted'] ?? null) ? str($c['accepted'], 30) : ''] : null;
      }
      if (str($b['log'] ?? '', 160) !== '') $q['log'][] = ['at' => gmdate('c'), 'what' => str($b['log'], 160)];
    });
    out(['inquiry' => $q]);

  case 'inquiry-reply': // aparece en la página del huésped y le llega por correo
    post_only(); need_admin();
    $b = body();
    $text = str($b['text'] ?? '', 4000);
    if ($text === '') fail('The message is empty');
    $q = change_inquiry('id', (string) ($b['id'] ?? ''), function (&$q) use ($text) {
      $q['thread'][] = ['by' => 'host', 'at' => gmdate('c'), 'text' => $text];
      if ($q['status'] === 'new') $q['status'] = 'replied';
      $q['unread'] = false;
    });
    $link = $q['key'] !== '' ? stay_link($q) : '';
    send_mail($q['email'], ($q['lang'] === 'es' ? 'Tu solicitud ' : 'Your request ') . "{$q['code']} · Nikan Ká", $text . "\n\n" . ($link !== '' ? ($q['lang'] === 'es' ? 'Tu página: ' : 'Your page: ') . "$link\n" : ''), settings()['email']);
    out(['inquiry' => $q]);

  case 'events': // retiros con fecha
    post_only(); need_admin();
    $clean = [];
    foreach (array_slice((array) (body()['events'] ?? []), 0, 200) as $e) {
      if (!is_array($e) || !is_date($e['from'] ?? null) || !is_date($e['to'] ?? null) || $e['to'] <= $e['from']) continue;
      $clean[] = ['id' => preg_replace('/[^a-z0-9]/i', '', str($e['id'] ?? '', 24)) ?: bin2hex(random_bytes(6)), 'from' => $e['from'], 'to' => $e['to'], 'title' => two($e['title'] ?? [], 120), 'text' => two($e['text'] ?? [], 1200),
        'img' => photo_src($e['img'] ?? ''), 'price' => amount($e['price'] ?? 0), 'currency' => currency($e['currency'] ?? ''), 'spots' => max(0, min(99, (int) ($e['spots'] ?? 0))), 'live' => !empty($e['live']), 'block' => !empty($e['block']),
        'type' => ($e['type'] ?? '') === 'special' ? 'special' : 'retreat', 'showFrom' => is_date($e['showFrom'] ?? null) ? $e['showFrom'] : '', 'showTo' => is_date($e['showTo'] ?? null) ? $e['showTo'] : ''];
    }
    save('events', $clean);
    out(['ok' => true]);

  case 'subscriber-delete':
    post_only(); need_admin();
    $id = body()['id'] ?? '';
    with_lock(function () use ($id) { save('subscribers', array_values(array_filter(load('subscribers', []), function ($x) use ($id) { return $x['id'] !== $id; }))); });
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
        'label' => str($e['label'] ?? '', 120), 'inquiry' => str($e['inquiry'] ?? '', 40), 'houses' => houses($e['houses'] ?? []),
      ];
    }
    save('calendar', $clean);
    out(['ok' => true]);

  case 'settings':
    post_only(); need_admin();
    $b = body();
    $email = str($b['email'] ?? '', 160);
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('That email address is not valid');
    $old = settings();
    $r = is_array($b['rates'] ?? null) ? $b['rates'] : [];
    $extras = [];
    foreach (array_slice(is_array($r['extras'] ?? null) ? $r['extras'] : [], 0, 200, true) as $id => $x) {
      if (preg_match('/^[a-z]+:\w{1,20}$/', (string) $id) && amount($x['price'] ?? 0) > 0) $extras[$id] = ['price' => amount($x['price']), 'per' => ($x['per'] ?? '') === 'group' ? 'group' : 'person'];
    }
    $c = is_array($b['contact'] ?? null) ? $b['contact'] : [];
    save('settings', [
      'email' => $email, 'autoReply' => !empty($b['autoReply']), 'feed' => $old['feed'], 'site' => $old['site'],
      'contact' => ['whatsapp' => preg_replace('/\D/', '', str($c['whatsapp'] ?? '', 40)), 'instagram' => str($c['instagram'] ?? '', 200), 'facebook' => str($c['facebook'] ?? '', 200)],
      'notice' => ['on' => !empty($b['notice']['on'])] + two($b['notice'] ?? [], 300), 'samples' => ($b['samples'] ?? true) !== false,
      'rates' => ['show' => !empty($r['show']), 'currency' => currency($r['currency'] ?? ''), 'whole' => amount($r['whole'] ?? 0), 'fuego' => amount($r['fuego'] ?? 0), 'tierra' => amount($r['tierra'] ?? 0), 'agua' => amount($r['agua'] ?? 0),
        'min' => max(0, min(30, (int) ($r['min'] ?? 0))), 'extras' => (object) $extras],
    ]);
    out(['ok' => true]);

  case 'password':
    post_only(); need_admin();
    $b = body();
    if (!password_verify((string) ($b['current'] ?? ''), $auth['hash'] ?? '')) fail('The current password does not match', 403);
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
