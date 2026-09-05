import { promises as fs } from "fs";
import path from "path";
import type { Product } from "./types";

export interface CatalogFile {
  source: string;
  note?: string;
  count: number;
  products: Product[];
}

const CATALOG_PATH = path.join(process.cwd(), "data", "catalog.json");

export async function loadCatalogFile(): Promise<CatalogFile | null> {
  try {
    const raw = await fs.readFile(CATALOG_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<CatalogFile>;
    if (!Array.isArray(parsed.products)) return null;
    return {
      source: typeof parsed.source === "string" ? parsed.source : "unknown",
      note: parsed.note,
      count: parsed.products.length,
      products: parsed.products as Product[],
    };
  } catch {
    return null;
  }
}

function isValidProduct(product: Partial<Product>): product is Product {
  const price = product.price;
  const inventory = product.inventory;
  const delivery = product.delivery_days;
  return (
    typeof product.id === "string" &&
    product.id.length > 0 &&
    typeof product.name === "string" &&
    product.name.length > 0 &&
    typeof price === "number" &&
    Number.isFinite(price) &&
    price >= 0 &&
    typeof inventory === "number" &&
    Number.isFinite(inventory) &&
    inventory >= 0 &&
    (delivery === null ||
      (typeof delivery === "number" &&
        Number.isFinite(delivery) &&
        delivery >= 0)) &&
    typeof product.attributes === "object" &&
    product.attributes !== null &&
    Array.isArray(product.tags)
  );
}

export function productsFromCatalog(file: CatalogFile): Product[] {
  return file.products.flatMap((p) => {
    const normalized = {
      ...p,
      attributes: p.attributes ?? {},
      tags: p.tags ?? [],
      ai_score: p.ai_score ?? 50,
      image_hint: p.image_hint ?? p.name,
    };
    if (!isValidProduct(normalized)) {
      console.warn("Skipping invalid catalog product", { product_id: p?.id });
      return [];
    }
    return [normalized];
  });
}
