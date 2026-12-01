# LegisBusca — requerimientos técnicos del agente

Documento para la evaluación del prototipo del **Programa de Formación en Inteligencia Artificial Aplicada al Trabajo Legislativo**.

Describe qué tiene que hacer el agente, cómo está implementado de punta a punta y qué pieza es un modelo, una regla, una API o un proceso del navegador. La demo funciona sin clave de un modelo de lenguaje. El detalle de uso está en el [README](../README.md). La instancia pública es [legisbusca.vercel.app](https://legisbusca.vercel.app).

## 1. Problema que el agente tiene que resolver

El buscador oficial de expedientes pide palabras clave sobre el sumario:

<https://parlamentaria.legislatura.gob.ar/pages/ExpedienteBusqueda.aspx>

Ese campo no interpreta una idea. Busca que el texto escrito aparezca dentro del sumario, que suele estar en mayúsculas y en lenguaje normativo («SE CREA EL PROGRAMA ALQUILER GARANTIZADO»).

Por eso el agente tiene un trabajo concreto:

1. Recibir la consulta en lenguaje cotidiano, por teclado, voz o imagen.
2. Traducirla a una consulta técnica: una palabra o frase corta de sumario, más los filtros que el registro ya ofrece (tipo, año, fechas, autor, comisión, estado, número, ley).
3. Ejecutar esa consulta contra el webservice público.
4. Mostrar la traducción, para que se pueda auditar.
5. Si la muestra queda amplia, proponer hasta tres reformulaciones ancladas en la pregunta original.

No redacta un dictamen ni resume el articulado. El articulado no está en el índice que consulta.

## 2. Requerimientos funcionales

| ID | Requerimiento | Cómo se verifica |
| --- | --- | --- |
| RF1 | Traducir una frase cotidiana a un término de sumario, no enviar la oración. | «No puedo pagar el alquiler» queda en `ALQUILER`. La frase completa da 0; la dirigida, una muestra. |
| RF2 | Reconocer expediente (`3509-D-2026`, «expediente 3509 de 2026») y buscarlo por número y año. | El modo de la interpretación es `expediente`. |
| RF3 | Reconocer «ley 6292» como sanción y no como la palabra «ley». «Proyecto de ley» no dispara esa regla. | El modo es `ley`. |
| RF4 | Detectar tipo (ley, resolución, declaración), año («este año», «el año pasado», un año escrito), fechas explícitas y estado «en comisión». | Los filtros aparecen en el panel «Consulta técnica». |
| RF5 | Resolver un autor o una comisión contra el autocompletado público y usar el id oficial. | «Declaraciones de Grillo sobre teatro» busca el id de autor, no el texto suelto. |
| RF6 | Leer un barrio de la Ciudad como lugar y asociarlo a su comuna. No tratarlo como apellido. | «Villa Crespo» es Comuna 15, término `VILLA CRESPO`, sin autor. |
| RF7 | Tratar «últimos» como recencia abierta y «última semana» o «último mes» como un rango de fechas en el calendario de Buenos Aires. | La semana queda en `fechaDesde` / `fechaHasta`. |
| RF8 | Si la muestra es amplia, devolver hasta tres sugerencias reutilizando la pregunta. | Villa Crespo propone la Comuna 15, una calle y la última semana. |
| RF9 | Ofrecer una versión clásica, sin traducción, con los campos del registro. | Ruta `/clasica`. |
| RF10 | Ofrecer los canales públicos de la Oficina de Atención Ciudadana. El prototipo no guarda el mensaje: arma un `mailto`. | Ruta `/atencion`. |
| RF11 | Comparar, cuando la frase es larga, la búsqueda literal contra la dirigida y mostrar las dos cantidades. | El panel de traducción informa las dos cifras. |
| RF12 | Cada resultado enlaza al expediente en el registro oficial. | El botón «Ver en el registro». |

## 3. Requerimientos de acceso y de límite

- La voz usa la Web Speech API del navegador, en `es-AR`, para dictar y para leer la explicación y los sumarios. Hace falta un navegador que la exponga y permiso de micrófono. Chrome y Edge suelen tenerla.
- Una imagen con texto se lee en el navegador con Tesseract y el modelo de idioma `spa`. La imagen no se sube.
- Si el OCR no encuentra texto y hay una clave de Gemini, se puede pedir una descripción. Hay que confirmarlo: esa imagen sí sale del navegador y no se guarda.
- No hay cuentas, base de datos ni historial en el servidor.
- Tope de 12 expedientes en la muestra dirigida y 5 en la comparación literal.
- Tiempo de espera al registro: 18 segundos. Caché en memoria de 20 segundos para la misma búsqueda exitosa. Tope de 30 consultas por minuto por IP en la ruta de la demo.
- El identificador de las peticiones es `LegisBusca/0.1 (prototipo academico; consulta publica)`.

## 4. Recorrido de una consulta

```text
persona
  teclado, o voz (Web Speech, en el navegador),
  o imagen (Tesseract en el navegador; Gemini solo si se confirma)
        |
        v
Next.js, en Vercel
  1. intérprete determinístico
  2. opcional: Gemini ajusta filtros, no redacta la explicación
  3. cliente del webservice (autor, comisión, búsqueda)
  4. orden de la muestra y sugerencias de acotación
        |
        v
https://parlamentaria.legislatura.gob.ar/webservices/Json.asmx
y AutoCompletar.asmx
        |
        v
pantalla: frase humana, consulta técnica, grafo, sugerencias, expedientes
```

La pantalla deja las tres etapas a la vista: lenguaje humano, consulta técnica y muestra. El grafo del centro dibuja esos nodos con los valores reales de la consulta. No simula un embedding ni una red neuronal: este agente no calcula vectores.

## 5. Dónde corre cada pieza

| Pieza | Dónde | ¿Hace falta un servidor propio? |
| --- | --- | --- |
| Interfaz | Navegador | No. Es el frontend de Next.js. |
| Voz (reconocimiento y lectura) | Navegador, motor del sistema | No. No pasa por nuestro servidor. |
| OCR de una imagen con texto | Navegador, Tesseract.js | No. El modelo de idioma se descarga al navegador. |
| Intérprete, léxico, comunas, sugerencias | Servidor de Next.js, en cada request | El de Vercel alcanza. No hay un proceso aparte. |
| Llamadas al registro legislativo | Servidor de Next.js | Sí, del lado servidor, para no depender del CORS del navegador y para aplicar el límite de uso. |
| Gemini, si hay clave | Servidor de Next.js llama a la API de Google | La clave no se envía al navegador. Sin clave, esta pieza no existe. |
| Índice, cola, base, login | No están | Una versión institucional los sumaría. Acá no. |

No hay un modelo alojado en la máquina del prototipo. Lo que siempre responde es código.

## 6. Modelos: abierto, cerrado, o ninguno

### 6.1 El intérprete no es un modelo

El núcleo es un intérprete determinístico en `src/lib/agente/interpretar.ts`.

Normaliza (minúsculas, sin tildes, `ñ` como `n`) y aplica reglas en este orden: expediente, ley, fechas escritas, «última semana» / «último mes» / «últimos», año, tipo, estado, comisión, barrio o comuna, tema del léxico, autor.

Eso se eligió a propósito. El registro responde a filtros, no a una paráfrasis. Una regla se puede leer, testear y explicar en la defensa. Un modelo generativo, solo, puede devolver la oración original y el registro contesta vacío.

El léxico de temas está en `src/lib/agente/lexico.ts`. Los 48 barrios y su comuna están en `src/lib/agente/comunas.ts`, según la división vigente de la Ciudad. Un barrio de una sola palabra (Palermo, Flores, Belgrano) avisa que pudo ser un apellido: en ese caso hay que anteponer «diputado» o «diputada».

### 6.2 Tesseract: modelo abierto, en el cliente

`tesseract.js` con el paquete de idioma español (`spa`) es un modelo de reconocimiento óptico abierto. Corre en el navegador. Sirve para una carátula o una captura con texto. Falla con letra manuscrita o con una foto borrosa. No interpreta el sentido de la imagen: extrae caracteres y ese texto entra al mismo intérprete.

### 6.3 Voz: modelo del navegador, no nuestro

La Web Speech API usa el reconocedor y la síntesis que trae el navegador o el sistema operativo. No elegimos el proveedor, no vemos el audio y no lo guardamos. Si el navegador no la tiene, la consulta sigue por teclado o por imagen.

### 6.4 Gemini: modelo cerrado, API, opcional

Si existe `GEMINI_API_KEY`, el servidor llama a la API de Gemini (`GEMINI_MODEL`, por defecto `gemini-2.0-flash`) en un ciclo de hasta tres rondas. Es un modelo cerrado: los pesos no están en este repositorio y la inferencia ocurre en la infraestructura de Google.

El modelo no redacta la respuesta. Elige una herramienta por vez: `interpretar`, `resolver_autor`, `resolver_comision`, `buscar_en_registro`, `buscar_por_numero` o `buscar_por_ley`. El modo de llamada es `ANY`, la temperatura va en 0 y el servidor corta el ciclo cuando una búsqueda ya respondió. La frase «Cómo lo entendí» se vuelve a armar desde lo que devolvieron las herramientas.

Antes de tocar el registro, el servidor rechaza un sumario que sea la oración completa o que tenga más de cuatro palabras. Esa llamada queda en la traza como supervisión rechazada y el modelo puede corregirla dentro de las tres rondas. Una llamada válida pero equivocada sí se ejecuta y se muestra. Si el modelo no llega a una búsqueda, sigue el recorrido fijo del intérprete y la pantalla lo dice.

Sin la clave, la demo no llama a ninguna API de lenguaje. La pantalla dice que la selección de herramientas no corrió. La portada, la voz, el OCR y la búsqueda dirigida siguen con el intérprete.

Hay un segundo uso, también opcional y confirmado por la persona: si el OCR no leyó texto, Gemini puede mirar la imagen y proponer una consulta. La imagen viaja en esa petición y no se persiste. No es una herramienta del ciclo de búsqueda.

### 6.5 Qué no usa este prototipo

No usa embeddings, búsqueda vectorial, RAG ni LangChain. Esas piezas sirven cuando el corpus está partido en pasajes y la respuesta se arma citándolos. Acá el corpus útil es el sumario, y el contrato del registro es un filtro.

El ciclo de herramientas está montado sobre la API de Gemini. No está montado un enrutador como AI Gateway, ni un modelo abierto alojado por la administración. Para una versión interna, el mismo contrato de herramientas podría apuntar a un modelo cerrado contratado o a uno abierto servido dentro del perímetro, si el texto no puede salir.

## 7. Contrato de la consulta técnica

La interpretación que viaja al registro tiene, como máximo, estos campos:

| Campo | Ejemplo | Parámetro del webservice |
| --- | --- | --- |
| `termino` | `ALQUILER`, `VILLA CRESPO`, `COMUNA 15` | `Sumario` |
| `tipo` | ley `1`, resolución `2`, declaración `3` | `IdProyectoTipo` |
| `anio` | `2026` | `AnioParlamentario` |
| `fechaDesde`, `fechaHasta` | `19/11/2026` | `FechaDesde`, `FechaHasta` |
| `autorTexto` → id | Grillo → id del autocompletado | `IdAutoresInternos` |
| `comisionTexto` → id | ubicación resuelta | `IdUbicacion` |
| `estado` | en comisión, id `7` | `IdEstado` |
| expediente | número y año | `GetExpedienteByNroyAnio` |
| ley | `6292` | `GetSancionNroDeLey` (`NroDeLey`) |

`GetExpedienteAvanzadaJson` exige todos los parámetros, aunque vayan vacíos. Si falta uno, el servidor del registro responde error.

`Sumario` es una frase contenida. No es un AND de palabras sueltas ni un buscador semántico. Por eso el agente manda un solo término. «Alquiler» y «Villa Crespo» no se concatenan: si hay un tema del léxico, ese tema es el sumario y el barrio queda como lugar leído, disponible para una sugerencia. Si el único eje es el barrio, el sumario es el nombre del barrio (`VILLA CRESPO`) o, si la persona ya dijo la comuna, `COMUNA 15`.

Una palabra que puede ser nombre, apellido o calle no se manda como autor sin año. `GetExpedienteAvanzadaJson` con solo `IdAutoresInternos` no responde a tiempo. El servidor cruza esa palabra con los listados que alimentan la [composición actual](https://www.legislatura.gob.ar/seccion/composicion-actual.html) y la [composición histórica](https://www.legislatura.gob.ar/seccion/composicion-historica.html) (`GetDiputadosActivosNuevo` y `GetDiputadosHistorico`). Si el apellido coincide, muestra unas pocas fichas del sumario y una muestra de un solo año de esa persona, y pregunta cuál de las dos seguir. El apellido tiene que ser exacto: «Conde» no elige a «García Conde». «Condena» y «condecoración» no se presentan como la calle.

## 8. Sugerencias cuando la muestra es amplia

Se arman en `src/lib/agente/sugerir.ts`, sin modelo. Aparecen si la búsqueda es del agente y se cumple alguna de estas condiciones: la muestra trae 8 o más expedientes, la persona dijo «últimos» sin fecha, o nombró un barrio.

Como máximo hay tres, en este orden:

1. **Comuna.** Si dijo un barrio, la primera sugerencia reescribe la pregunta hacia la comuna. Para «¿cuáles son los últimos proyectos ingresados para aplicar en el barrio de Villa Crespo?» la sugerencia es: «¿Querés saber cuáles son los últimos proyectos ingresados para la Comuna 15?». La consulta que se dispara es `últimos proyectos ingresados para la Comuna 15`, y el sumario pasa a `COMUNA 15`.
2. **Calle.** Si nombró un lugar y no una calle, pregunta «¿Buscás una calle o avenida en especial?» y deja el campo listo para completar. No busca hasta que la persona agrega la calle.
3. **Última semana.** Si no hay fechas, pregunta «¿Querés los resultados de la última semana?» y vuelve a interpretar la frase con un desde/hasta de siete días en hora de Buenos Aires.
4. Si todavía falta para llegar a tres y la muestra es larga: «este año» y «solo proyectos de ley».

Una búsqueda ya precisa (un número de expediente, una ley, o pocos resultados sin barrio ni «últimos») no muestra sugerencias.

## 9. API del registro

Host: `https://parlamentaria.legislatura.gob.ar`.

- `webservices/Json.asmx/GetExpedienteAvanzadaJson`
- `webservices/Json.asmx/GetExpedienteByNroyAnio`
- `webservices/Json.asmx/GetSancionNroDeLey`
- `webservices/AutoCompletar.asmx/GetAutoresInternos`
- `webservices/AutoCompletar.asmx/GetUbicaciones`

No pide clave. El campo `TieneSancion` del JSON a menudo viene vacío; cuando el registro no informa la sanción, la pantalla lo dice. El enlace de cada expediente es `pages/expediente.aspx?id=`.

## 10. Qué exigiría una versión de uso interno, y por qué no está

1. **Enrutador y perímetro.** El ciclo de herramientas ya corre contra Gemini cuando hay clave. Falta un enrutador como AI Gateway y la opción de servir un modelo abierto dentro de la administración. La lectura de imágenes no es una herramienta de ese ciclo: sigue siendo un pedido aparte, confirmado por la persona.
2. **Modelo sin clave.** Sin `GEMINI_API_KEY` el recorrido fijo del intérprete cumple la búsqueda. La selección del modelo no se simula.
3. **Índice propio.** El `LIKE` del sumario confunde homónimos («colectivo» dentro de «inconsciente colectivo», «locación» dentro de «colocación»). El paso siguiente es copiar los sumarios públicos a Postgres con búsqueda de texto completo. Embeddings solo si eso no alcanza.
4. **OCR por lotes.** El del navegador alcanza para una carátula. Un worker haría falta para PDF del expediente digital, que el webservice no siempre expone.
5. **Observabilidad.** Registrar el filtro elegido y si la persona abrió el expediente oficial. No registrar audio ni imagen.
6. **Identidad y trámites.** Siguen en la Oficina de Atención Ciudadana. Este prototipo no inicia expedientes.

## 11. Cómo probarlo

Las pruebas unitarias fijan la fecha en el 26 de noviembre de 2026, así «este año» y «última semana» no dependen del día en que se corren.

```bash
npm test
npm run typecheck
```

Contra la instancia ya desplegada:

```bash
BASE_URL=https://legisbusca.vercel.app npm run prueba:api
```

Esa prueba habla con el registro real. Comprueba que «No puedo pagar el alquiler» se traduce a `ALQUILER` y que `3509-D-2026` se resuelve como expediente.

En la interfaz, la consulta de Villa Crespo tiene que mostrar el sumario `VILLA CRESPO`, la Comuna 15 y las tres sugerencias del apartado 8.

## 12. Criterio de evaluación que este diseño sostiene

El agente se evalúa por la traducción, no por la elocuencia.

- ¿La consulta técnica es más específica que la frase y sigue siendo fiel a lo preguntado?
- ¿Se puede reconstruir, campo por campo, por qué salió ese filtro?
- ¿La frase completa y la búsqueda dirigida dan cantidades distintas, y esa diferencia se muestra?
- ¿Cuando el resultado es amplio, las sugerencias salen de la pregunta y no de una lista genérica?
- ¿Sigue funcionando si no hay clave de un modelo cerrado?

Si esas cinco respuestas son sí, el prototipo cumple el eje del trabajo: pasar del lenguaje cotidiano a una consulta técnica sobre el registro legislativo, con las piezas gratuitas que alcanzan para demostrarlo y con el resto de la infraestructura explicada para una etapa posterior.
