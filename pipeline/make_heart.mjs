// Human Reference Atlas heart + its vessels (CC BY 4.0) -> public/heart.glb, light enough for a phone.
// node pipeline/make_heart.mjs
import fs from "node:fs";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, simplifyPrimitive, unpartition, weldPrimitive } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const URL = "https://cdn.humanatlas.io/digital-objects/ref-organ", here = (f) => new globalThis.URL(`../${f}`, import.meta.url);
const files = { "models/heart-female.glb": "heart-female/v1.3/assets/3d-vh-f-heart.glb", "models/vessels-female.glb": "blood-vasculature-female/latest/assets/3d-vh-f-blood-vasculature.glb" };
// part in the atlas -> [name on the page, share of triangles kept]
const parts = [
  [/left_cardiac_atrium/, "LA", 1], [/right_cardiac_atrium/, "RA", 1], [/left_ventricle/, "LV", 1], [/right_ventricle/, "RV", .7], [/interventricular_septum/, "septum", .4],
  [/aortic_arch|ascending_aorta|carotid_artery_a|subclavian_artery_a|cephalic_artery_a/, "aorta", .45],
  [/pulmonary_(trunk|artery)/, "pulmonary", .6], [/pulmonary_vein/, "pveins", .6], [/superior_vena_cava|inferior_vena_cava_a/, "cava", .5],
  [/coronary_artery/, "coronary", .5], [/cardiac_vein|coronary_sinus/, "veins", .4]];

const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const out = new Document(), buffer = out.createBuffer(), scene = out.createScene(); let total = 0;
for (const [f, url] of Object.entries(files)) {
  if (!fs.existsSync(here(f))) fs.writeFileSync(here(f), Buffer.from(await (await fetch(`${URL}/${url}`)).arrayBuffer()));
  for (const node of (await io.read(here(f).pathname.slice(1))).getRoot().listNodes()) {
    const part = node.getMesh() && parts.find(([re]) => re.test(node.getName())); if (!part) continue;
    for (const p of node.getMesh().listPrimitives()) {
      const copy = (a, type) => a && out.createAccessor().setType(type).setArray(a.getArray().slice()).setBuffer(buffer);
      const q = out.createPrimitive().setAttribute("POSITION", copy(p.getAttribute("POSITION"), "VEC3")).setAttribute("NORMAL", copy(p.getAttribute("NORMAL"), "VEC3"));
      if (p.getIndices()) q.setIndices(copy(p.getIndices(), "SCALAR"));
      weldPrimitive(q); if (part[2] < 1) simplifyPrimitive(q, { simplifier: MeshoptSimplifier, ratio: part[2], error: .002 });
      total += q.getIndices().getCount() / 3;
      scene.addChild(out.createNode(`${part[1]}-${node.getName()}`).setMesh(out.createMesh(part[1]).addPrimitive(q)));
    }
  }
}
await out.transform(dedup(), prune(), unpartition(), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 14, quantizeNormal: 10 }));
const bytes = await io.writeBinary(out); fs.writeFileSync(here("public/heart.glb"), bytes);
console.log(Math.round(total), "triangles", Math.round(bytes.length / 1024), "KB");
