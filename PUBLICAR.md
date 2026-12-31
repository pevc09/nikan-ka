# Publicar Nikan Ká en un hosting

El sitio es HTML, CSS y JavaScript. El panel de administración (`/admin/`) necesita además **PHP 7.4 o superior**,
que traen casi todos los hostings (Hostinger, cPanel, etc.). No usa base de datos.

## Pasos

1. Sube **toda la carpeta** al hosting (por FTP o el administrador de archivos), con HTTPS activo.
2. Abre `https://tu-dominio/admin/` **enseguida**: la primera visita pide crear la contraseña del panel.
   Hasta que la crees, cualquiera que abra esa dirección podría crearla.
3. En **Settings**, escribe el correo donde quieres recibir cada consulta, el WhatsApp y las redes.
4. Haz una prueba completa: envía una solicitud desde el sitio, comprueba que llega el correo, respóndela en el panel y
   abre el enlace del huésped. El servidor (`api/index.php`) se probó con PHP 8.3 en una
   computadora; falta probarlo en el hosting, sobre todo que los correos lleguen y no caigan en spam.
5. Revisa `privacy.html` con el cliente: es un borrador del aviso de privacidad.
6. Antes del lanzamiento, quita de `index.html` la línea `<meta name="robots" content="noindex, nofollow">`.

## Dónde se guarda cada cosa

| Qué | Dónde |
|---|---|
| Textos y sus 10 versiones anteriores, solicitudes, comentarios, calendario, retiros, boletín, tarifas, contraseña (cifrada) | `api/data/` (se crea sola) |
| Fotos subidas desde el panel y en los comentarios | `media/` (se crea sola) |

Si el panel avisa que no puede guardar, da permiso de escritura a las carpetas `api/` y a la raíz del sitio
(o crea `api/data/` y `media/` a mano con permiso de escritura).

**Copia de seguridad:** descarga `api/data/` y `media/`. Al subir una versión nueva del sitio, no las borres.

## Solicitudes, costo y pago

1. El visitante diseña su estancia (fechas, casa, experiencias por hora) y la envía sin pagar.
2. Recibe un código y un enlace privado (`stay.html#k=…`). Quien tenga ese enlace ve la solicitud: no se comparte.
3. En **Inquiries** se le responde y se le manda el costo, con un enlace de pago opcional (Stripe, Mercado Pago, PayPal…).
   El sitio no cobra ni guarda tarjetas: el pago ocurre en ese servicio y se marca a mano con **Mark as paid**.
4. El huésped acepta el costo en su página, y **Confirm and reserve dates** aparta las fechas en el calendario.

## Tarifas

En **Rates**. Mientras no se active «Show guests an estimate», el sitio no enseña ningún precio.

## Retiros con fecha

En **Retreats**. El apartado «Próximos retiros» solo aparece en el sitio cuando hay alguno publicado y vigente.

## Otros calendarios

En **Calendar** se importa un `.ics` de Airbnb, Booking o Google, y se copia el enlace del calendario propio para
pegarlo allá. La importación es manual: hay que repetirla cuando haya reservas nuevas.

## Comentarios de la comunidad

Cualquiera puede dejar su nombre, un texto y hasta cuatro fotos en «Alrededor del fuego», sin cuenta. Nada se publica
hasta que lo apruebas en **Comments**. Mientras no haya ninguno aprobado, el sitio enseña tres tarjetas marcadas como «Ejemplo».
Hay un límite de 4 mensajes por hora desde una misma conexión. Al borrar un comentario se borran también sus fotos.

## Videos

Los cuatro clips están en `assets/video/` (cuadrados, sin sonido, en bucle). Para cambiar uno, reemplaza `nombre.mp4` y su
primer cuadro `assets/img/nombre-poster.webp`, con los mismos nombres.

## Idiomas

La página abre siempre en inglés; el visitante pasa al español con el botón ES y su navegador lo recuerda.
El panel está solo en inglés y los textos se escriben solo en inglés. Al publicar, el panel traduce al español
los textos que cambiaron (servicio gratuito MyMemory, sin clave, unos 5,000 caracteres al día) y los guarda.
Los textos originales conservan su traducción cuidada. Para otros idiomas, traduce el navegador del visitante.

## Sin PHP (vista previa)

En GitHub Pages o al abrir el sitio sin PHP, el panel entra en **modo demostración**: funciona igual, pero guarda
solo en el navegador donde se usa y no pide contraseña. **Load sample data** lo llena con datos marcados como «Sample». Sirve para enseñarlo, no para trabajar.

## Si cambias el código

Los archivos se piden con `?v=9`. Al cambiar un `.js` o `.css`, sube ese número en todos los `.html` y `.js` a la vez,
para que los navegadores no mezclen versiones.
