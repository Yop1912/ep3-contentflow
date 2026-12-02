// agregar_reacciones.js - evidencia de automatización (agrega 20 reacciones nuevas)
// Usa 20 usuarios que hoy están "Inactivo" (cambia K2 y V4) y manda 10 reacciones
// a publicaciones de la campaña "Copa ContentFlow" (pasa a "Cumplida": cambia K3 y V5).
const cf = db.getSiblingDB("contentflow");
const usuarios = ["user_1", "user_3", "user_9", "user_11", "user_13", "user_26", "user_44", "user_52", "user_58", "user_61",
                  "user_67", "user_68", "user_71", "user_76", "user_81", "user_105", "user_106", "user_109", "user_135", "user_137"];
const publicaciones = [
  // 10 de la campaña Copa ContentFlow
  "pub_542", "pub_13", "pub_69", "pub_172", "pub_558", "pub_287", "pub_90", "pub_447", "pub_542", "pub_13",
  // 10 que no están en ninguna campaña
  "pub_1", "pub_3", "pub_4", "pub_5", "pub_7", "pub_10", "pub_11", "pub_14", "pub_15", "pub_16"
];
const nuevas = usuarios.map((u, i) => ({
  _id: `react_extra_${i + 1}`,
  usuario_id: u,
  publicacion_id: publicaciones[i],
  tipo_reaccion: "Me gusta",
  fecha: "2025-06-30T21:00:00"
}));
cf.reacciones.insertMany(nuevas);
print("reacciones: " + cf.reacciones.countDocuments());   // debe dar 4860
