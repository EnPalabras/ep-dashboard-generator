# Editar la tienda online

La tienda propia de En Palabras (ep-storefront) muestra el catálogo de Tiendanube (productos, precios, stock) y un
contenido propio que vive en la base: menú, banners, home, textos por producto y por categoría. Estas herramientas
editan ese contenido. Precios, stock, fotos de producto y descripciones largas se cambian en el admin de Tiendanube,
no acá.

## Borrador y publicado

- Todo cambio va al **borrador**. El borrador se ve en https://ep-storefront.vercel.app (staging: catálogo real,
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
cuyas subcategorías son las pestañas>, "promo"?: { "label": "HASTA 20% OFF", "tiers": [{ "min": 2, "off": 10 },
{ "min": 3, "off": 15 }, { "min": 4, "off": 20 }], "startsAt"?, "endsAt"? } }`. Las píldoras "2 productos",
"3 productos" y "4 o más" filtran los combos por cuántos productos traen y están siempre; la promo sólo les suma
el "% OFF" según `min` (4 = 4 o más). La promo es de campaña: con `endsAt` se apaga sola. No inventes
descuentos: tienen que ser los que aplica Tiendanube.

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
