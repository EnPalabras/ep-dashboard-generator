# Editar la tienda online

La tienda propia de En Palabras (ep-storefront) muestra el catálogo de Tiendanube (productos, precios, stock) y un
contenido propio que vive en la base: menú, banners, home, textos por producto y por categoría. Estas herramientas
editan ese contenido. Precios, stock, fotos de producto y descripciones largas se cambian en el admin de Tiendanube,
no acá.

## Borrador y publicado

- Todo cambio va al **borrador**. El borrador se ve en https://demo.enpalabras.com.ar (staging: catálogo real,
  sin poder comprar).
- **Publicar** copia secciones del borrador a lo publicado, que es lo que va a mostrar la tienda de verdad.
  Publicá sólo cuando la persona lo pide después de ver staging, y confirmá antes qué secciones (pendientes_tienda).
- Cada cambio queda en el historial con quién lo hizo y se puede deshacer (historial_tienda, deshacer_cambio_tienda).

## Cómo trabajar

1. Leé la sección con ver_tienda. Para pasar de un nombre de producto o categoría a su ID, usá catalogo_tienda.
2. Cambiá sólo lo que pidieron y mandá la sección completa con editar_seccion_tienda. Para textos de un producto,
   editar_producto_tienda; para nombre o imágenes de una categoría, editar_categoria_tienda.
3. Las imágenes tienen que estar en `https://assets.enpalabras.com.ar`: si te pasan un archivo o un link de Drive,
   subilo con subir_imagen_tienda y usá la URL que devuelve. Desde un chat no podés recibir el archivo: pedí un link
   de Drive compartido como "cualquiera con el enlace".
4. Pasale a la persona el link de staging para que lo vea, y recién después ofrecé publicar.

Si core rechaza un cambio, devuelve qué campo está mal: corregilo y volvé a mandarlo. No inventes IDs ni URLs.
Textos en castellano rioplatense (voseo). No inventes ofertas: envío gratis, cuotas y descuentos son los reales.

## Secciones

**navigation**: el menú. Lista de ítems, en orden:
- `{ "type": "category", "categoryId": 123, "expand": true }`: una categoría de Tiendanube. Con `expand` muestra sus
  subcategorías. El nombre y la imagen salen de categoryContent (o de Tiendanube).
- `{ "type": "link", "label": "Creá tu juego", "href": "/crea-tu-juego/", "image": "https://..." }`: un link
  (`href` empieza con `/` o `https://`; las URLs internas terminan en `/`).
- `{ "type": "group", "label": "Más información", "children": [ ... ] }`: un grupo con ítems adentro.
- Cualquier ítem puede llevar `"visibility": "desktop"` o `"mobile"` para verse sólo en uno. Sin `visibility` se
  ve en los dos. El footer muestra todos.

**menuPromos**: la imagen promocional arriba del menú mobile (lista; se muestra la primera vigente). Cada una:
`{ "href", "alt", "image": { "src", "width", "height" }, "startsAt"?, "endsAt"? }`. Proporción de referencia 690×148.

**heroSlides**: banners del home, en orden. Cada uno:
`{ "href": "/productos/", "alt": "texto para lectores de pantalla", "desktop": { "src", "width", "height" },
"mobile": { "src", "width", "height" }, "startsAt"?: "2026-12-20T03:00:00Z", "endsAt"?: "..." }`.
Las medidas son las que devuelve subir_imagen_tienda. Con fechas, el banner aparece y se va solo (hora argentina =
UTC−3). En el borrador se ven también los programados a futuro.

**valueProps**: las frases cortas debajo de los banners (lista de textos).

**homeOrder**: el orden de las secciones de la home. Lista con estas claves, sin repetir: `hero` (banners),
`valueProps`, `paraQuien`, `categories`, `launches`, `combos`, `reels`, `bestSellers`, `desconectados` (fija),
`about`, `reviews`. Lo que no está en la lista no se muestra.

**paraQuien**: "¿Para quién es?" (o `null` para sacarla): `{ "kicker"?, "title", "cta"?: { "label", "href" },
"startsAt"?, "endsAt"?, "tabs": [{ "label", "dot": "#RRGGBB", "kicker", "text", "cta": { "label", "href" },
"items": [{ "productId", "name"?, "description"?, "pill"?, "hideShipping"? }] }] }`. `name` reemplaza el nombre
de Tiendanube en la tarjeta; `pill` es la etiqueta verde sobre la foto. Con fechas, la sección aparece y se va sola.

**launches**: "Últimos lanzamientos": `{ "kicker"?, "title", "badge"?: "Nuevo", "items": [{ "productId",
"description"? }] }`. Sin `description` se usa el texto de la tarjeta del producto (productTexts).

**combos**: `{ "kicker"?, "title", "text"?, "categoryId": <categoría de combos>, "tabsCategoryId": <categoría
cuyas subcategorías son las pestañas> }`. Las píldoras "2 productos", "3 productos" y "4 o más" filtran los combos
por cuántos productos traen. El "% OFF" de cada una y el "HASTA X% OFF" salen solos de la promo por cantidad que
está cargada en la app de Tiendanube: acá no se cargan descuentos.

**campaigns**: las campañas (Navidad, Black Friday...), en orden. Se muestra la primera vigente; con fechas aparece
y se va sola, y sin campañas vigentes no se ve nada de esto. Cada una:
`{ "name": "Navidad", "url": "/navidad/", "color": "#C8102E", "navLabel": "REGALOS DE NAVIDAD",
"topbar"?: { "text": "Hasta 20% OFF +", "highlight"?: "HOY ENVÍO GRATIS EN TODO", "tail"?: ". Termina en",
"button"?: "Ver regalos", "color"?: "#A50F1E", "countdown"?: "daily" | ["2026-12-24T03:00:00Z", ...] },
"installmentsText"?, "shippingText"?: "Hoy envío gratis", "freeShippingMinAmount"?: 0, "valueProp"?, "seal"?: "NAVIDAD",
"moreInfoLinks"?: [{ "label", "href" }], "page"?: { "bannerNote"?, "bannerColor"?, "background"?, "shipBy"?: "20/12",
"allProductsUrl"? }, "startsAt"?, "endsAt"? }`.
- `topbar`: la barra de arriba del menú (`name` | texto, lo destacado en amarillo y el contador). `countdown`
  `"daily"` cuenta hasta la medianoche de cada día; con fechas, hasta la primera que no pasó.
- `navLabel`: el link destacado al principio del menú de escritorio, que lleva a `url`.
- `installmentsText` reemplaza el texto de cuotas de la barra de beneficios; `shippingText` es cómo se llama el
  envío gratis en las tarjetas y la barra; `freeShippingMinAmount` pisa el mínimo de envío gratis mientras dura (0 =
  en todo). Tienen que ser reales: no inventes ofertas.
- `valueProp`: una frase más en la cinta de la home. `seal`: el sello verde "-X% NAVIDAD" en las tarjetas con
  descuento. `moreInfoLinks`: links que se suman al final de "Más info" (bases y condiciones).
- `page`: la página de la campaña, si tiene una en el código (hoy, `/navidad/`): `bannerNote` va en amarillo debajo
  de las escalas, `shipBy` arma "Pedí antes del 20/12 y llega antes de Nochebuena.".

**bestSellers**: "Los más vendidos": `{ "kicker"?, "title", "text"?, "cta"?, "tabsCategoryId", "excludeCategoryId"? }`.
Muestra los productos de cada subcategoría en el orden de Tiendanube, sin los de `excludeCategoryId` (combos).

**reels**: "En Palabras de otros": `{ "title", "items": [{ "video": URL mp4, "poster": URL imagen, "alt",
"productId"? }] }`.

**reviews**: `{ "title", "subtitle"? }`.

**homeCategories**: tarjetas de categorías del home: `{ "title", "cards": [{ "categoryId" }], "allProductsImage" }`.
La imagen de cada tarjeta sale de categoryContent.

**about**: "Por qué En Palabras": `{ "title", "image", "items": [{ "icon": "brain|card|atom|chat", "title", "text" }] }`.

**benefits**: `{ "installments": { "count", "minAmount" } | null, "freeShipping": { "minAmount" } | null,
"announcements": ["installments", "free-shipping"] }`. Montos en pesos. `announcements` dice cuáles se anuncian en
la barra de arriba. Tienen que coincidir con lo configurado en Tiendanube.

**store**: datos del footer: `{ "legalName", "whatsapp" (sólo números), "social": [{ "network", "href" }],
"paymentLogos": [{ "name", "src" }], "shippingLogos": [...] }`.

**productTexts**: por ID de producto: `{ "badge"?, "label"?, "shortDescription"? }`. `badge` es la etiqueta sobre
la foto, `label` el texto de la tarjeta y `shortDescription` la bajada de la ficha.

**categoryContent**: por ID de categoría: `{ "menuLabel"?, "menuImage"?, "cardImage"? }`.

**catalogFilter**: `{ "categoryId": 123 | null }`: la categoría cuyos hijos se usan como filtro en el listado.

## Páginas de texto

Políticas, preguntas frecuentes, información de envíos y de compra, compras internacionales, TyC de campañas,
privacidad: páginas que son sólo texto y se ven en `/<handle>/` (ej. `/politicas-privacidad/`). Ya no se editan en
el admin de Tiendanube: lo que se cambie ahí no llega a la tienda nueva.

- paginas_tienda lista las páginas o devuelve una (borrador o publicado).
- editar_pagina_tienda crea o cambia una en el borrador: `titulo`, `texto` en Markdown (`## Subtítulo`,
  `### Pregunta`, listas con `-`, `**negrita**`, `[texto](/ruta/)`; un salto de línea simple también corta la línea),
  o `preguntas` para preguntas frecuentes (`grupo`, `pregunta`, `respuesta`; reemplaza la lista entera), y
  `titulo_seo`/`descripcion_seo` (sin "| En Palabras", que se agrega solo). `borrar: true` la saca.
- publicar_paginas_tienda pasa páginas del borrador a lo publicado. Mismo criterio que publicar_tienda.

Las páginas con diseño propio (Nosotros, Creá tu juego, landings de temporada o SEO, campañas) no son de acá: van
en el código del storefront.

## Blog

Los posts del blog se ven en `/blog/` y en `/blog/posts/<handle>/`. Ya no se escriben en el blog de Tiendanube.

- posts_blog lista los posts o devuelve uno (borrador o publicado).
- editar_post_blog crea o cambia uno en el borrador: `titulo`, `texto` en Markdown (igual que las páginas),
  `fecha` (AAAA-MM-DD), `portada` (subila antes con subir_imagen_tienda, carpeta `blog`), `autor`, `resumen` para la
  tarjeta del listado, `productos` (IDs de TN que se muestran como tarjetas al final) y `titulo_seo`/`descripcion_seo`.
  El handle es la URL: minúsculas y guiones, y no se cambia una vez publicado. `borrar: true` lo saca.
- publicar_posts_blog pasa posts del borrador a lo publicado. Mismo criterio que publicar_tienda.
