# El día que la web pase a nikan-ka.com

Estos archivos están preparados, pero **no hacen nada todavía**: mientras sea un prototipo, la página sigue fuera de Google.

1. Copia `robots.txt` y `sitemap.xml` a la raíz del dominio.
2. Copia `htaccess.txt` a la raíz con el nombre `.htaccess`. Lleva las direcciones del sitio anterior (lista del 31 de diciembre de 2026)
   a su apartado nuevo. No se ha probado en un hosting real: abre dos o tres de esas direcciones y comprueba que llegan.
3. En `index.html`, cambia `https://pevc09.github.io/nikan-ka/` por `https://nikan-ka.com/` en todas las líneas donde aparece,
   y quita `<meta name="robots" content="noindex, nofollow">`.
4. En Google Search Console, agrega el dominio y envía `https://nikan-ka.com/sitemap.xml`.

La página en español tiene su propia dirección: la misma con `?lang=es`.
