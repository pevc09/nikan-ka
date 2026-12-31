/** La versión ligera de una foto de assets (lado corto a 600 px, herramientas/fotos.mjs), para tarjetas y miniaturas. Las subidas desde el panel se quedan igual. */
export const small = (src) => (src || '').replace(/^assets\/img\/([\w-]+\.webp)$/, 'assets/img/s/$1');
