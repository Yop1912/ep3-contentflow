// actualizar.js - EP3 Forma A (ContentFlow)
// Construye las 3 colecciones de contentflow_analitica.
// Re-ejecutable: vacía la colección destino antes de insertar.
// Uso:
//   docker run --rm -it -v "$(pwd)/scripts:/scripts" mongo:8.0 \
//     mongosh "mongodb+srv://<TU-HOST-ATLAS>/" --username <usuario> --file /scripts/actualizar.js

const src = db.getSiblingDB("contentflow");
const an  = db.getSiblingDB("contentflow_analitica");

// Índices para que los $lookup sean rápidos (si ya existen, no pasa nada)
src.reacciones_limpias.createIndex({ publicacion_id: 1 });
src.reacciones_limpias.createIndex({ usuario_id: 1 });
src.comentarios.createIndex({ publicacion_id: 1 });
src.comentarios.createIndex({ usuario_id: 1 });
src.publicaciones.createIndex({ usuario_id: 1 });

// T2: solo comentarios con texto (excluye "" y textos de puros espacios)
const soloConTexto = {
  $match: {
    $expr: { $gt: [{ $strLenCP: { $trim: { input: { $ifNull: ["$comentario", ""] } } } }, 0] }
  }
};
const contar = { $count: "n" };
const totalDe = (campo) => ({ $ifNull: [{ $first: `$${campo}.n` }, 0] });

function reemplazar(coll, docs) {
  coll.deleteMany({});
  if (docs.length > 0) coll.insertMany(docs);
}

// ---------- 1) interacciones_publicacion (600) ----------
print("Generando interacciones_publicacion...");
const ip = src.publicaciones.aggregate([
  // T5: cruce con reacciones_limpias (T1 hecho en NiFi) y comentarios con texto (T2)
  { $lookup: { from: "reacciones_limpias", localField: "_id", foreignField: "publicacion_id",
               pipeline: [contar], as: "r" } },
  { $lookup: { from: "comentarios", localField: "_id", foreignField: "publicacion_id",
               pipeline: [soloConTexto, contar], as: "c" } },
  // T4: texto -> fecha
  { $addFields: { fecha_dt: { $toDate: "$fecha_publicacion" } } },
  { $project: {
      _id: 1,
      categoria: 1,
      tipo: 1,
      fecha_publicacion: "$fecha_dt",
      hora: { $hour: "$fecha_dt" },
      reacciones: totalDe("r"),
      comentarios: totalDe("c")
  } },
  // T6: interacciones
  { $addFields: { interacciones: { $add: ["$reacciones", "$comentarios"] } } }
]).toArray();
reemplazar(an.interacciones_publicacion, ip);

// ---------- 2) actividad_usuario (300) ----------
print("Generando actividad_usuario...");
const au = src.usuarios.aggregate([
  { $lookup: { from: "publicaciones", localField: "_id", foreignField: "usuario_id",
               pipeline: [contar], as: "p" } },
  { $lookup: { from: "reacciones_limpias", localField: "_id", foreignField: "usuario_id",
               pipeline: [contar], as: "r" } },
  { $lookup: { from: "comentarios", localField: "_id", foreignField: "usuario_id",
               pipeline: [soloConTexto, contar], as: "c" } },
  { $addFields: {
      interacciones: { $add: [totalDe("p"), totalDe("r"), totalDe("c")] },
      pais_tmp: { $toLower: { $trim: { input: "$pais" } } }
  } },
  { $project: {
      _id: 1,
      nombre: 1,
      // T3: sin espacios, primera letra mayúscula y el resto minúscula
      pais: { $concat: [
        { $toUpper: { $substrCP: ["$pais_tmp", 0, 1] } },
        { $substrCP: ["$pais_tmp", 1, { $subtract: [{ $strLenCP: "$pais_tmp" }, 1] }] }
      ] },
      dispositivo: 1,
      interacciones: 1,
      // T6: segmento
      segmento: { $switch: {
        branches: [
          { case: { $gte: ["$interacciones", 40] }, then: "Alto" },
          { case: { $gte: ["$interacciones", 10] }, then: "Medio" },
          { case: { $gte: ["$interacciones", 1] },  then: "Bajo" }
        ],
        default: "Inactivo"
      } }
  } }
]).toArray();
reemplazar(an.actividad_usuario, au);

// ---------- 3) cumplimiento_campanas (12) ----------
print("Generando cumplimiento_campanas...");
const cc = src.campanas.aggregate([
  // localField es un arreglo: $lookup cruza con cualquiera de sus publicaciones
  { $lookup: { from: "reacciones_limpias", localField: "publicaciones_asociadas", foreignField: "publicacion_id",
               pipeline: [contar], as: "r" } },
  { $lookup: { from: "comentarios", localField: "publicaciones_asociadas", foreignField: "publicacion_id",
               pipeline: [soloConTexto, contar], as: "c" } },
  { $project: {
      _id: 1,
      nombre: 1,
      reacciones_logradas: totalDe("r"),
      comentarios_logrados: totalDe("c"),
      meta_reacciones: "$metricas_objetivo.reacciones",
      meta_comentarios: "$metricas_objetivo.comentarios"
  } },
  { $addFields: {
      cumplimiento_reacciones: { $round: [{ $multiply: [{ $divide: ["$reacciones_logradas", "$meta_reacciones"] }, 100] }, 1] },
      cumplimiento_comentarios: { $round: [{ $multiply: [{ $divide: ["$comentarios_logrados", "$meta_comentarios"] }, 100] }, 1] }
  } },
  { $addFields: {
      estado: { $switch: {
        branches: [
          { case: { $and: [{ $gte: ["$cumplimiento_reacciones", 100] }, { $gte: ["$cumplimiento_comentarios", 100] }] }, then: "Cumplida" },
          { case: { $or:  [{ $gte: ["$cumplimiento_reacciones", 100] }, { $gte: ["$cumplimiento_comentarios", 100] }] }, then: "Parcial" }
        ],
        default: "No cumplida"
      } }
  } }
]).toArray();
reemplazar(an.cumplimiento_campanas, cc);

// ---------- Resumen ----------
print("reacciones_limpias:        " + src.reacciones_limpias.countDocuments());
print("interacciones_publicacion: " + an.interacciones_publicacion.countDocuments());
print("actividad_usuario:         " + an.actividad_usuario.countDocuments());
print("cumplimiento_campanas:     " + an.cumplimiento_campanas.countDocuments());
print("paises: " + JSON.stringify(an.actividad_usuario.distinct("pais")));
