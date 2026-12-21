# Publicar Nikan Ká en un hosting

El sitio es HTML, CSS y JavaScript. El panel de administración (`/admin/`) necesita además **PHP 7.4 o superior**,
que traen casi todos los hostings (Hostinger, cPanel, etc.). No usa base de datos.

## Pasos

1. Sube **toda la carpeta** al hosting (por FTP o el administrador de archivos), con HTTPS activo.
2. Abre `https://tu-dominio/admin/` **enseguida**: la primera visita pide crear la contraseña del panel.
   Hasta que la crees, cualquiera que abra esa dirección podría crearla.
3. En **Settings**, escribe el correo donde quieres recibir cada consulta nueva.
4. Antes del lanzamiento, quita de `index.html` la línea `<meta name="robots" content="noindex, nofollow">`.

## Dónde se guarda cada cosa

| Qué | Dónde |
|---|---|
| Textos, consultas, calendario, contraseña (cifrada) | `api/data/` (se crea sola) |
| Fotos subidas desde el panel | `media/` (se crea sola) |

Si el panel avisa que no puede guardar, da permiso de escritura a las carpetas `api/` y a la raíz del sitio
(o crea `api/data/` y `media/` a mano con permiso de escritura).

**Copia de seguridad:** descarga `api/data/` y `media/`. Al subir una versión nueva del sitio, no las borres.

## Idiomas

El panel está solo en inglés y los textos se escriben solo en inglés. Al publicar, el panel traduce al español
los textos que cambiaron (servicio gratuito MyMemory, sin clave, unos 5,000 caracteres al día) y los guarda.
Los textos originales conservan su traducción cuidada. Para otros idiomas, traduce el navegador del visitante.

## Sin PHP (vista previa)

En GitHub Pages o al abrir el sitio sin PHP, el panel entra en **modo demostración**: funciona igual, pero guarda
solo en el navegador donde se usa y no pide contraseña. Sirve para enseñarlo, no para trabajar.
