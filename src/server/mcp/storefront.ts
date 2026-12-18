// Herramientas del conector para editar el contenido de la tienda propia (ep-storefront) por la API de en-palabras-core.

import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

const ROOT = path.resolve(import.meta.dir, "../../..");
const CORE_URL = process.env.CORE_API_URL || "https://api.enpalabras.com.ar";
const STORE_ID = Number(process.env.STOREFRONT_STORE_ID) || 1705915;
const STAGING_URL = process.env.STOREFRONT_STAGING_URL || "https://demo.enpalabras.com.ar";
const TN_API = `https://storefront-api.tiendanube.com/2026-11/stores/${STORE_ID}`;

const SECTIONS = [
  "navigation",
  "menuPromos",
  "campaigns",
  "homeOrder",
  "heroSlides",
  "valueProps",
  "paraQuien",
  "homeCategories",
  "launches",
  "combos",
  "reels",
  "bestSellers",
  "about",
  "reviews",
  "benefits",
  "store",
  "productTexts",
  "categoryContent",
  "catalogFilter",
] as const;
type Section = (typeof SECTIONS)[number];

const text = (t: string): CallToolResult => ({ content: [{ type: "text", text: t }] });
const fail = (t: string): CallToolResult => ({ content: [{ type: "text", text: t }], isError: true });
const json = (value: unknown) => JSON.stringify(value, null, 2);

class CoreError extends Error {}

async function core<T>(
  actor: string,
  method: string,
  route: string,
  body?: unknown,
): Promise<T> {
  const token = process.env.STOREFRONT_ADMIN_TOKEN;
  if (!token) throw new CoreError("El conector no tiene configurado STOREFRONT_ADMIN_TOKEN.");
  const response = await fetch(`${CORE_URL}/storefront/${STORE_ID}/admin${route}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "x-actor": actor,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const issues = Array.isArray(payload.issues)
      ? `\n- ${payload.issues
          .map((issue) =>
            typeof issue === "string" ? issue : `${(issue.path ?? []).join(".")}: ${issue.message}`,
          )
          .join("\n- ")}`
      : "";
    throw new CoreError(`${payload.error ?? `core respondió ${response.status}`}${payload.message ? `: ${payload.message}` : ""}${issues}`);
  }
  return payload as T;
}

const stageOf = (estado?: "borrador" | "publicado") => (estado === "publicado" ? "published" : "draft");

async function section<T = unknown>(actor: string, name: Section, stage: string): Promise<T> {
  const result = await core<{ value: T }>(actor, "GET", `/sections/${name}?stage=${stage}`);
  return result.value;
}

async function catalog(): Promise<string> {
  const get = async (resource: string, fields: string) => {
    const rows: Record<string, unknown>[] = [];
    for (let page = 1; page < 20; page++) {
      const response = await fetch(`${TN_API}/${resource}?fields=${fields}&per_page=200&page=${page}`);
      if (!response.ok) break;
      const data = ((await response.json()) as { data?: Record<string, unknown>[] }).data ?? [];
      rows.push(...data);
      if (data.length < 200) break;
    }
    return rows;
  };
  const [categories, products] = await Promise.all([
    get("categories", "id,name,handle,parent"),
    get("products", "id,name,handle"),
  ]);
  const line = (row: Record<string, unknown>, keys: string[]) =>
    keys.map((key) => String(row[key] ?? "").replace(/,/g, " ")).join(",");
  return [
    "CATEGORÍAS (id,nombre,handle,padre)",
    ...categories.map((row) => line(row, ["id", "name", "handle", "parent"])),
    "",
    "PRODUCTOS VISIBLES (id,nombre,handle)",
    ...products.map((row) => line(row, ["id", "name", "handle"])),
  ].join("\n");
}

const result = (what: string, change: { id: string }, revalidated: boolean) =>
  text(
    `${what} en el borrador (cambio ${change.id}). Se ve en ${STAGING_URL}` +
      `${revalidated ? "" : " en unos minutos (no se pudo avisar al sitio)"}. ` +
      "Para que pase a la tienda publicada hay que publicarlo con publicar_tienda.",
  );

export function registerStorefrontTools(server: McpServer, user: { email: string }): void {
  const actor = user.email;
  const sectionEnum = z.enum(SECTIONS);

  server.registerTool(
    "guia_tienda",
    {
      title: "Guía para editar la tienda",
      description:
        "Cómo está armado el contenido de la tienda online (menú, banners, home, textos por producto y categoría), " +
        "borrador y publicado, y las reglas para editarlo. Leela antes de cambiar algo de la tienda.",
      annotations: { readOnlyHint: true },
    },
    async () => text(readFileSync(path.join(ROOT, "docs/conector/tienda.md"), "utf8")),
  );

  server.registerTool(
    "ver_tienda",
    {
      title: "Ver el contenido de la tienda",
      description:
        "Devuelve una sección del contenido de la tienda (o todas) en JSON, del borrador (por defecto) o lo publicado.",
      inputSchema: {
        seccion: sectionEnum.optional(),
        estado: z.enum(["borrador", "publicado"]).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ seccion, estado }) => {
      try {
        const stage = stageOf(estado);
        if (seccion) return text(json(await section(actor, seccion, stage)));
        const all = await core<{ sections: unknown }>(actor, "GET", `/sections?stage=${stage}`);
        return text(json(all.sections));
      } catch (e: any) {
        return fail(e.message);
      }
    },
  );

  server.registerTool(
    "catalogo_tienda",
    {
      title: "Productos y categorías de la tienda",
      description:
        "IDs, nombres y handles de las categorías y los productos visibles de Tiendanube. El contenido de la tienda " +
        "referencia productos y categorías por ID: usalo para pasar de un nombre a su ID.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        return text(await catalog());
      } catch (e: any) {
        return fail(`No se pudo leer el catálogo: ${e.message}`);
      }
    },
  );

  server.registerTool(
    "pendientes_tienda",
    {
      title: "Qué falta publicar",
      description: "Lista las secciones donde el borrador es distinto de lo publicado.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const [draft, published] = await Promise.all(
          ["draft", "published"].map((stage) =>
            core<{ sections: Record<string, unknown> }>(actor, "GET", `/sections?stage=${stage}`),
          ),
        );
        const pending = SECTIONS.filter(
          (name) => JSON.stringify(draft!.sections[name]) !== JSON.stringify(published!.sections[name]),
        );
        return text(pending.length ? `Sin publicar: ${pending.join(", ")}` : "El borrador está igual a lo publicado.");
      } catch (e: any) {
        return fail(e.message);
      }
    },
  );

  server.registerTool(
    "editar_seccion_tienda",
    {
      title: "Cambiar una sección de la tienda",
      description:
        "Reemplaza una sección entera del borrador. Primero leela con ver_tienda, cambiá sólo lo pedido y mandá la " +
        "sección completa. Para el texto, badge o descripción de un producto usá editar_producto_tienda, y para " +
        "nombre o imágenes de una categoría, editar_categoria_tienda.",
      inputSchema: {
        seccion: sectionEnum,
        valor: z.any().describe("La sección completa, con la misma forma que devuelve ver_tienda"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ seccion, valor }) => {
      try {
        const r = await core<{ change: { id: string }; revalidated: boolean }>(
          actor,
          "PUT",
          `/sections/${seccion}`,
          { value: valor },
        );
        return result(`Listo: ${seccion} quedó cambiada`, r.change, r.revalidated);
      } catch (e: any) {
        return fail(`No se guardó: ${e.message}`);
      }
    },
  );

  const optionalText = z.string().nullable().optional();

  server.registerTool(
    "editar_producto_tienda",
    {
      title: "Cambiar los textos de un producto",
      description:
        "Cambia en el borrador el badge (etiqueta sobre la foto, ej. '+100k vendidos'), el texto de la tarjeta o la " +
        "descripción corta de la ficha de un producto. Lo que no mandes queda igual; null lo borra.",
      inputSchema: {
        producto_id: z.number().int().positive(),
        badge: optionalText,
        texto_tarjeta: optionalText,
        descripcion_corta: optionalText,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ producto_id, badge, texto_tarjeta, descripcion_corta }) => {
      try {
        const texts = await section<Record<string, Record<string, string>>>(actor, "productTexts", "draft");
        const current = { ...texts[String(producto_id)] };
        const apply = (key: string, value: string | null | undefined) => {
          if (value === undefined) return;
          if (value === null || !value.trim()) delete current[key];
          else current[key] = value.trim();
        };
        apply("badge", badge);
        apply("label", texto_tarjeta);
        apply("shortDescription", descripcion_corta);
        const next = { ...texts };
        if (Object.keys(current).length) next[String(producto_id)] = current;
        else delete next[String(producto_id)];
        const r = await core<{ change: { id: string }; revalidated: boolean }>(actor, "PUT", "/sections/productTexts", {
          value: next,
        });
        return result(`Listo: producto ${producto_id} → ${json(current)}`, r.change, r.revalidated);
      } catch (e: any) {
        return fail(`No se guardó: ${e.message}`);
      }
    },
  );

  server.registerTool(
    "editar_categoria_tienda",
    {
      title: "Cambiar nombre o imágenes de una categoría",
      description:
        "Cambia en el borrador cómo se muestra una categoría: nombre en el menú (si no hay, se usa el de Tiendanube), " +
        "imagen en el menú mobile e imagen de la tarjeta del home. Lo que no mandes queda igual; null lo borra. Las " +
        "imágenes tienen que estar en assets.enpalabras.com.ar: subilas antes con subir_imagen_tienda.",
      inputSchema: {
        categoria_id: z.number().int().positive(),
        nombre_menu: optionalText,
        imagen_menu: optionalText,
        imagen_tarjeta: optionalText,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ categoria_id, nombre_menu, imagen_menu, imagen_tarjeta }) => {
      try {
        const all = await section<Record<string, Record<string, string>>>(actor, "categoryContent", "draft");
        const current = { ...all[String(categoria_id)] };
        const apply = (key: string, value: string | null | undefined) => {
          if (value === undefined) return;
          if (value === null || !value.trim()) delete current[key];
          else current[key] = value.trim();
        };
        apply("menuLabel", nombre_menu);
        apply("menuImage", imagen_menu);
        apply("cardImage", imagen_tarjeta);
        const next = { ...all };
        if (Object.keys(current).length) next[String(categoria_id)] = current;
        else delete next[String(categoria_id)];
        const r = await core<{ change: { id: string }; revalidated: boolean }>(
          actor,
          "PUT",
          "/sections/categoryContent",
          { value: next },
        );
        return result(`Listo: categoría ${categoria_id} → ${json(current)}`, r.change, r.revalidated);
      } catch (e: any) {
        return fail(`No se guardó: ${e.message}`);
      }
    },
  );

  server.registerTool(
    "subir_imagen_tienda",
    {
      title: "Subir una imagen para la tienda",
      description:
        "Sube una imagen a assets.enpalabras.com.ar desde un link público (sirve un link de Google Drive compartido " +
        "como 'cualquiera con el enlace') y devuelve su URL y medidas. Las medidas hacen falta para los banners.",
      inputSchema: {
        url: z.string().url(),
        carpeta: z.string().optional().describe("ej. banners, categorias, productos"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async ({ url, carpeta }) => {
      try {
        const folder = encodeURIComponent((carpeta ?? "imagenes").toLowerCase());
        const asset = await core<{ url: string; width: number | null; height: number | null }>(
          actor,
          "POST",
          `/assets?folder=${folder}`,
          { url },
        );
        const size = asset.width && asset.height ? ` (${asset.width}×${asset.height})` : "";
        return text(`Subida: ${asset.url}${size}`);
      } catch (e: any) {
        return fail(`No se subió: ${e.message}`);
      }
    },
  );

  const pageInput = {
    titulo: z.string().optional(),
    texto: optionalText.describe("Markdown: ## subtítulos, listas con -, **negrita**, [link](/ruta/)"),
    preguntas: z
      .array(z.object({ grupo: z.string().optional(), pregunta: z.string(), respuesta: z.string() }))
      .nullable()
      .optional()
      .describe("Para preguntas frecuentes: reemplaza la lista entera; la respuesta va en Markdown"),
    titulo_seo: optionalText,
    descripcion_seo: optionalText,
  };

  server.registerTool(
    "paginas_tienda",
    {
      title: "Ver las páginas de texto de la tienda",
      description:
        "Sin handle, lista las páginas de texto (políticas, preguntas frecuentes, envíos...) con su última edición. " +
        "Con handle (la URL sin barras, ej. politicas-privacidad), devuelve su contenido en Markdown.",
      inputSchema: { handle: z.string().optional(), estado: z.enum(["borrador", "publicado"]).optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ handle, estado }) => {
      try {
        const stage = stageOf(estado);
        if (!handle) {
          const r = await core<{ pages: { handle: string; title: string; updatedAt: string }[] }>(
            actor,
            "GET",
            `/pages?stage=${stage}`,
          );
          return text(r.pages.map((p) => `- /${p.handle}/ · ${p.title} · ${p.updatedAt.slice(0, 10)}`).join("\n") || "No hay páginas.");
        }
        const r = await core<{ page: unknown }>(actor, "GET", `/pages/${encodeURIComponent(handle)}?stage=${stage}`);
        return text(json(r.page));
      } catch (e: any) {
        return fail(e.message);
      }
    },
  );

  server.registerTool(
    "editar_pagina_tienda",
    {
      title: "Crear, cambiar o borrar una página de texto",
      description:
        "Cambia en el borrador una página de texto (se ve en /<handle>/). Lo que no mandes queda igual; null lo " +
        "borra. Si la página no existe, se crea (necesita título y texto o preguntas). borrar: true la saca del " +
        "borrador. Las páginas con diseño propio (Nosotros, landings) no son de acá: van en código.",
      inputSchema: { handle: z.string(), borrar: z.boolean().optional(), ...pageInput },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ handle, borrar, titulo, texto, preguntas, titulo_seo, descripcion_seo }) => {
      try {
        const route = `/pages/${encodeURIComponent(handle)}`;
        if (borrar) {
          const r = await core<{ change: { id: string }; revalidated: boolean }>(actor, "DELETE", route);
          return result(`Borrada /${handle}/`, r.change, r.revalidated);
        }
        const current = await core<{ page: Record<string, unknown> }>(actor, "GET", `${route}?stage=draft`)
          .then((r) => r.page)
          .catch(() => ({}) as Record<string, unknown>);
        const { handle: _, updatedAt: __, ...page } = current;
        const apply = (key: string, value: unknown) => {
          if (value === undefined) return;
          if (value === null || (typeof value === "string" && !value.trim())) delete page[key];
          else page[key] = typeof value === "string" ? value.trim() : value;
        };
        apply("title", titulo);
        apply("body", texto);
        apply(
          "faq",
          preguntas?.map((p) => ({ ...(p.grupo ? { group: p.grupo } : {}), question: p.pregunta, answer: p.respuesta })) ??
            preguntas,
        );
        apply("seoTitle", titulo_seo);
        apply("seoDescription", descripcion_seo);
        const r = await core<{ change: { id: string }; revalidated: boolean }>(actor, "PUT", route, { page });
        return result(`Listo: /${handle}/`, r.change, r.revalidated);
      } catch (e: any) {
        return fail(`No se guardó: ${e.message}`);
      }
    },
  );

  server.registerTool(
    "publicar_paginas_tienda",
    {
      title: "Publicar páginas de texto",
      description:
        "Copia páginas del borrador a lo publicado (si se borró en el borrador, se borra también). Usalo sólo cuando " +
        "la persona lo pide explícitamente, después de verla en staging, y confirmá antes qué páginas se publican.",
      inputSchema: { handles: z.array(z.string()).min(1) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ handles }) => {
      try {
        const r = await core<{ changes: { id: string; section: string }[]; revalidated: boolean }>(
          actor,
          "POST",
          "/pages/publish",
          { handles },
        );
        return text(
          `Publicado: ${r.changes.map((c) => `${c.section} (cambio ${c.id})`).join(", ")}.` +
            (r.revalidated ? "" : " La tienda publicada lo va a mostrar en unos minutos."),
        );
      } catch (e: any) {
        return fail(`No se publicó: ${e.message}`);
      }
    },
  );

  server.registerTool(
    "posts_blog",
    {
      title: "Ver los posts del blog",
      description:
        "Sin handle, lista los posts del blog (del más nuevo al más viejo). Con handle (lo que va después de " +
        "/blog/posts/, sin barras), devuelve el post completo con su texto en Markdown.",
      inputSchema: { handle: z.string().optional(), estado: z.enum(["borrador", "publicado"]).optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ handle, estado }) => {
      try {
        const stage = stageOf(estado);
        if (!handle) {
          const r = await core<{ posts: { handle: string; title: string; publishedOn: string }[] }>(
            actor,
            "GET",
            `/posts?stage=${stage}`,
          );
          return text(
            r.posts.map((p) => `- /blog/posts/${p.handle}/ · ${p.title} · ${p.publishedOn}`).join("\n") ||
              "No hay posts.",
          );
        }
        const r = await core<{ post: unknown }>(actor, "GET", `/posts/${encodeURIComponent(handle)}?stage=${stage}`);
        return text(json(r.post));
      } catch (e: any) {
        return fail(e.message);
      }
    },
  );

  server.registerTool(
    "editar_post_blog",
    {
      title: "Crear, cambiar o borrar un post del blog",
      description:
        "Cambia en el borrador un post del blog (se ve en /blog/posts/<handle>/). Lo que no mandes queda igual; null " +
        "lo borra. Si no existe, se crea: necesita título, texto y fecha. La portada es una URL de " +
        "subir_imagen_tienda (carpeta blog). productos: IDs de TN que se muestran como tarjetas al final del post. " +
        "borrar: true lo saca del borrador.",
      inputSchema: {
        handle: z.string().describe("Minúsculas y guiones, ej. regalos-para-el-dia-del-padre"),
        borrar: z.boolean().optional(),
        titulo: z.string().optional(),
        texto: optionalText.describe("Markdown: ## subtítulos, listas con -, **negrita**, [link](/ruta/)"),
        resumen: optionalText.describe("Para la tarjeta del listado; si no hay, se usa el principio del texto"),
        portada: optionalText,
        autor: optionalText,
        fecha: z.string().optional().describe("Fecha de publicación que se muestra, AAAA-MM-DD"),
        productos: z.array(z.number().int()).nullable().optional(),
        titulo_seo: optionalText,
        descripcion_seo: optionalText,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ handle, borrar, titulo, texto, resumen, portada, autor, fecha, productos, titulo_seo, descripcion_seo }) => {
      try {
        const route = `/posts/${encodeURIComponent(handle)}`;
        if (borrar) {
          const r = await core<{ change: { id: string }; revalidated: boolean }>(actor, "DELETE", route);
          return result(`Borrado /blog/posts/${handle}/`, r.change, r.revalidated);
        }
        const current = await core<{ post: Record<string, unknown> }>(actor, "GET", `${route}?stage=draft`)
          .then((r) => r.post)
          .catch(() => ({}) as Record<string, unknown>);
        const { handle: _, updatedAt: __, ...post } = current;
        const apply = (key: string, value: unknown) => {
          if (value === undefined) return;
          if (value === null || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && !value.length))
            delete post[key];
          else post[key] = typeof value === "string" ? value.trim() : value;
        };
        apply("title", titulo);
        apply("body", texto);
        apply("summary", resumen);
        apply("image", portada);
        apply("author", autor);
        apply("publishedOn", fecha);
        apply("productIds", productos);
        apply("seoTitle", titulo_seo);
        apply("seoDescription", descripcion_seo);
        const r = await core<{ change: { id: string }; revalidated: boolean }>(actor, "PUT", route, { post });
        return result(`Listo: /blog/posts/${handle}/`, r.change, r.revalidated);
      } catch (e: any) {
        return fail(`No se guardó: ${e.message}`);
      }
    },
  );

  server.registerTool(
    "publicar_posts_blog",
    {
      title: "Publicar posts del blog",
      description:
        "Copia posts del borrador a lo publicado (si se borró en el borrador, se borra también). Usalo sólo cuando " +
        "la persona lo pide explícitamente, después de verlo en staging, y confirmá antes qué posts se publican.",
      inputSchema: { handles: z.array(z.string()).min(1) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ handles }) => {
      try {
        const r = await core<{ changes: { id: string; section: string }[]; revalidated: boolean }>(
          actor,
          "POST",
          "/posts/publish",
          { handles },
        );
        return text(
          `Publicado: ${r.changes.map((c) => `${c.section} (cambio ${c.id})`).join(", ")}.` +
            (r.revalidated ? "" : " La tienda publicada lo va a mostrar en unos minutos."),
        );
      } catch (e: any) {
        return fail(`No se publicó: ${e.message}`);
      }
    },
  );

  server.registerTool(
    "publicar_tienda",
    {
      title: "Publicar cambios de la tienda",
      description:
        "Copia secciones del borrador a lo publicado. Usalo sólo cuando la persona lo pide explícitamente, después " +
        "de haber visto el borrador en staging; antes confirmá con ella qué secciones se publican (pendientes_tienda).",
      inputSchema: { secciones: z.array(sectionEnum).min(1) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ secciones }) => {
      try {
        const r = await core<{ changes: { id: string; section: string }[]; revalidated: boolean }>(
          actor,
          "POST",
          "/publish",
          { sections: secciones },
        );
        return text(
          `Publicado: ${r.changes.map((c) => `${c.section} (cambio ${c.id})`).join(", ")}.` +
            (r.revalidated ? "" : " La tienda publicada lo va a mostrar en unos minutos."),
        );
      } catch (e: any) {
        return fail(`No se publicó: ${e.message}`);
      }
    },
  );

  server.registerTool(
    "historial_tienda",
    {
      title: "Últimos cambios de la tienda",
      description: "Quién cambió qué sección, cuándo y si fue en borrador o publicado. Cada cambio tiene un id para deshacerlo.",
      inputSchema: { limite: z.number().int().min(1).max(100).optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ limite }) => {
      try {
        const r = await core<{
          changes: { id: string; stage: string; section: string; action: string; actor: string; createdAt: string }[];
        }>(actor, "GET", `/changes?limit=${limite ?? 20}`);
        if (!r.changes.length) return text("Todavía no hay cambios.");
        return text(
          r.changes
            .map(
              (c) =>
                `- ${c.createdAt.slice(0, 16).replace("T", " ")} UTC · ${c.section} · ${c.stage === "draft" ? "borrador" : "publicado"} · ${c.action} · ${c.actor} · ${c.id}`,
            )
            .join("\n"),
        );
      } catch (e: any) {
        return fail(e.message);
      }
    },
  );

  server.registerTool(
    "deshacer_cambio_tienda",
    {
      title: "Deshacer un cambio de la tienda",
      description:
        "Vuelve la sección de un cambio a como estaba antes de ese cambio (queda registrado como un cambio nuevo). " +
        "Si después de ese cambio hubo otros en la misma sección, también se pierden: avisalo antes.",
      inputSchema: { cambio_id: z.string().uuid() },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async ({ cambio_id }) => {
      try {
        const r = await core<{ change: { id: string; stage: string; section: string }; revalidated: boolean }>(
          actor,
          "POST",
          `/changes/${cambio_id}/undo`,
        );
        const where = r.change.stage === "draft" ? `el borrador (${STAGING_URL})` : "lo publicado";
        return text(`Deshecho: ${r.change.section} volvió a como estaba en ${where}. Nuevo cambio ${r.change.id}.`);
      } catch (e: any) {
        return fail(`No se deshizo: ${e.message}`);
      }
    },
  );
}
