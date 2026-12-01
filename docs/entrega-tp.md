# Entrega del trabajo práctico

Programa de Formación en Inteligencia Artificial Aplicada al Trabajo Legislativo.
Unidad 4. Prototipo académico. Fecha de esta versión: 30 de noviembre de 2026.

## A. Descripción

**Nombre.** LegisBusca.

**Problema.** El buscador oficial de expedientes de la Legislatura de la Ciudad busca una frase dentro del sumario. Una consulta cotidiana, como «no puedo pagar el alquiler», no está escrita así y el registro responde vacío. La misma idea, reducida a `ALQUILER`, sí encuentra proyectos. El prototipo hace esa traducción y muestra el filtro, para que se pueda revisar.

**Modalidad.** Agente. El modelo, cuando hay clave, elige qué herramienta llamar. No es un recorrido fijo disfrazado: si la llamada es inválida, se rechaza y queda anotada; si es válida, se ejecuta aunque el filtro no sea el mejor. Sin clave, la selección no se simula. La pantalla lo dice y resuelve un intérprete determinístico.

**Plataforma.** Aplicación web en Next.js, publicada en Vercel. El registro es el webservice público de `parlamentaria.legislatura.gob.ar`, sin clave. El modelo, opcional, es Gemini (`gemini-2.0-flash` si no se indica otro) por su API en el nivel gratuito. La voz usa la Web Speech API del navegador. El OCR usa Tesseract.js con el modelo abierto `spa`, en el cliente.

**Recursos.** Hosting de Vercel en el plan hobby, el intérprete local, el webservice público, Tesseract y, solo si alguien carga `GEMINI_API_KEY`, la API de Gemini. No hay base de datos ni cuentas. No se guardan las consultas, el audio ni las imágenes.

**Cómo funciona.**

1. La persona escribe, dicta o adjunta una imagen. El texto de la imagen se lee en el navegador. Si el OCR no lee nada y hay clave, se puede pedir una lectura de la imagen: hay que confirmarlo, porque esa foto sí sale del navegador y no se guarda.
2. En el servidor, si hay clave, Gemini elige una herramienta por vez, con un máximo de tres rondas: `interpretar`, `resolver_autor`, `resolver_comision`, `buscar_en_registro`, `buscar_por_numero` o `buscar_por_ley`.
3. El servidor frena un sumario que sea la oración completa o que tenga más de cuatro palabras. Esa llamada no llega al registro. El modelo puede corregirla dentro de las rondas.
4. La explicación se reescribe desde los filtros que devolvieron las herramientas. El modelo no redacta los expedientes.
5. Si el modelo no llega a una búsqueda, sigue el recorrido fijo del intérprete y la traza lo dice.
6. Si la muestra queda amplia, hay hasta tres acotaciones (la comuna, una calle, la última semana). Las confirma la persona. No son una herramienta del modelo.
7. Cada expediente enlaza a la ficha oficial. La atención de trámites queda en la Oficina de Atención Ciudadana, por correo, sin guardar el mensaje.

**Qué está implementado, qué está probado y qué queda pendiente.**

| Pieza | Estado |
| --- | --- |
| Intérprete y búsqueda dirigida contra el webservice público | Implementada y probada, con y sin clave |
| Rechazo de la oración completa y traza de herramientas | Implementados. Probados con un modelo simulado, sin llamar a Gemini |
| Selección real de Gemini | Implementada en el servidor. No se ejecutó en esta corrida: no había `GEMINI_API_KEY`. La demo pública, sin esa clave, no debe presentarse como si el modelo hubiera elegido |
| Lectura de imagen dentro del ciclo de herramientas | No está. Sigue siendo un pedido aparte, confirmado por la persona |
| Índice propio, embeddings, enrutador tipo AI Gateway | No están. El registro sigue siendo el `LIKE` del sumario |

## B. Evidencia

Demo: [https://legisbusca.vercel.app](https://legisbusca.vercel.app).
Código: [https://github.com/igpaolillo-nrd/legisbusca](https://github.com/igpaolillo-nrd/legisbusca).

El 30 de noviembre de 2026, a la noche (hora de Argentina), esta versión consultó el webservice público **sin** `GEMINI_API_KEY`. La misma consulta de alquiler, repetida sobre [la demo pública](https://legisbusca.vercel.app/api/buscar?q=No%20puedo%20pagar%20el%20alquiler&modo=agente), devolvió lo mismo: sumario `ALQUILER`, frase completa en 0, 12 expedientes y selección no disponible.

| Consulta | Qué resolvió | Resultado |
| --- | --- | --- |
| No puedo pagar el alquiler | Sumario `ALQUILER`. La frase completa devolvió 0. Selección: no disponible | 12 expedientes. La pantalla avisa que resolvió el intérprete |
| Cuáles son los últimos proyectos ingresados para el barrio de Villa Crespo | Sumario `VILLA CRESPO`. Sugerencias: comuna, calle, última semana | 12 expedientes. El primero de la muestra fue el 2079-D-2026, sobre el libro *Villa Crespo* |
| 3509-D-2026 | Búsqueda por número, sin sumario | 1 expediente: sistema de puntuación para alquileres |
| Expedientes sobre el planeta Marte | Sin eje de búsqueda. No se inventó un sumario | 0 expedientes |

La pantalla de la primera consulta, en esta versión:

![Consulta sin clave: la frase se traduce a ALQUILER, la frase completa da 0 y la selección de herramientas no corre](evidencia-sin-clave.png)

Pruebas automáticas de la misma versión, corridas el 30 de noviembre de 2026:

```text
vitest 4.1.11
Test Files  5 passed (5)
Tests       40 passed (40)
tsc --noEmit  sin errores
```

Las pruebas del ciclo no llaman a Gemini ni al registro real. Inyectan las decisiones del modelo. Cubren:

- interpretar y después buscar `ALQUILER`, y comparar la frase literal;
- rechazar la oración completa, sin mandarla como búsqueda dirigida, y reintentar con el término corto;
- buscar `3509-D-2026` por número y no por la búsqueda avanzada;
- resolver el autor Grillo con el id `67243` y usar ese id en la búsqueda;
- devolver cero expedientes para `MARTE` cuando el registro responde vacío, sin inventar fichas;
- volver al intérprete si el modelo no llega a buscar;
- dejar la acotación como un paso de supervisión humana;
- leer una respuesta de Gemini con `functionCall`, un cierre de solo texto y una respuesta vacía.

## C. Reflexión

**Qué se simplificó.** El agente no lee el PDF del expediente ni arma un resumen jurídico. Traduce la consulta a un filtro que el registro ya sabe ejecutar. Una sola frase de sumario: el webservice no permite un «y» entre dos términos. Los 48 barrios están en una tabla, no en un modelo. «Últimos», solo, no se convierte en una fecha.

**Dificultades.** El parámetro `Sumario` es un `LIKE`. «Locación» aparece dentro de «colocación», «colectivo» dentro de «inconsciente colectivo» y «Conde» dentro de «condena». El orden de la muestra baja algunos de esos casos, no los elimina; cuando la palabra coincide con un legislador, las que no son la palabra entera quedan fuera de la muestra corta. El webservice exige todos los parámetros, aunque vayan vacíos. Pedirle todos los proyectos de una persona, sin año y sin sumario, no responde a tiempo: por eso esa consulta se hace de a un año. El id de un autor sale del autocompletado o de la composición, no del campo `autor_id` del expediente. Sin una clave de modelo, una demo en vivo no puede mostrar la selección: mostrarla con un guion fijo dejaría de ser un agente.

**Cómo se usó la inteligencia artificial para construirlo.** El prototipo se escribió con un asistente de código. El asistente no reemplaza la evidencia: las consultas de esta entrega se contrastaron contra el webservice público y contra las pruebas. El léxico, el rechazo de la oración y los textos de la pantalla se revisaron para que no afirmen una selección de modelo que no ocurrió.

**Qué ampliaría.** Cargar la clave y repetir en vivo las cuatro consultas de la tabla, para ver qué herramienta elige Gemini y si el rechazo de la oración completa alcanza. Después, un índice propio de sumarios. Recién si ese índice no alcanza, embeddings. La lectura de imágenes puede entrar al ciclo como una herramienta más, siempre con la confirmación de la persona.
