// Discovery probe for the Waffo SDK surface, run once against the owner's
// test-mode keys. Prints namespaces, methods and any existing stores.
import { WaffoPancake } from "@waffo/pancake-ts";

const merchantId = process.env.PAYMENT_TEST_MERCHANT_ID || "";
const privateKey = (process.env.PAYMENT_TEST_PRIVATE_KEY || "").replace(/\\n/g, "\n");
const client = new WaffoPancake({ merchantId, privateKey });
console.log("client keys:", Object.keys(client).join(", "));
for (const ns of Object.keys(client)) {
  const v = client[ns];
  if (v && typeof v === "object") {
    const names = [...Object.getOwnPropertyNames(Object.getPrototypeOf(v) ?? {}), ...Object.keys(v)].filter(n => !n.startsWith("_"));
    console.log(`  ${ns}: ${names.join(", ")}`);
  }
}
try {
  const stores = await client.stores.list();
  console.log("stores.list:", JSON.stringify(stores, null, 1).slice(0, 2500));
} catch (e) {
  console.log("stores.list error:", String(e?.message ?? e).slice(0, 400));
}
try {
  const products = await client.subscriptionProducts.list();
  console.log("subscriptionProducts.list:", JSON.stringify(products, null, 1).slice(0, 1500));
} catch (e) {
  console.log("products.list error:", String(e?.message ?? e).slice(0, 400));
}
