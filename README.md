# LegisBusca

Prototipo académico del **Programa de Formación en Inteligencia Artificial Aplicada al Trabajo Legislativo**.

No es un sitio de la Legislatura de la Ciudad Autónoma de Buenos Aires. Consulta el registro público de expedientes y muestra, al lado, cómo un agente traduce una pregunta cotidiana a una búsqueda que ese registro puede responder.

Repositorio público: [github.com/igpaolillo-nrd/legisbusca](https://github.com/igpaolillo-nrd/legisbusca).

Demo: [legisbusca.vercel.app](https://legisbusca.vercel.app). Funciona sin clave de modelo.

## El problema

El buscador oficial pide palabras clave sobre el sumario:

<https://parlamentaria.legislatura.gob.ar/pages/ExpedienteBusqueda.aspx>

El sumario es una frase normativa, casi siempre en mayúsculas («SE CREA EL PROGRAMA ALQUILER GARANTIZADO»). El webservice busca esa frase como texto contenido, no como una idea. Por eso:

- «no puedo pagar el alquiler» devuelve **cero** expedientes;
- «ALQUILER» devuelve los proyectos que hablan de alquiler.

La consulta ciudadana y el índice oficial no hablan el mismo idioma. El agente hace esa traducción y la deja a la vista.

## Cómo se usa

1. En la portada, escribí como le contarías el tema a otra persona. Enter busca.
2. **Modo agente** (activo al entrar) elige tipo, año, autor, comisión y una palabra de sumario. **Modo literal** manda la frase tal cual, para ver el comportamiento del buscador clásico.
3. El micrófono dicta en español (`es-AR`) si el navegador lo permite. Chrome y Edge suelen tenerlo; hace falta permiso de micrófono.
4. La cámara, o el signo +, adjunta una imagen. El texto se lee **en el navegador** con un OCR de código abierto y después entra al mismo agente. La imagen no se sube.
5. Si el OCR no encuentra texto y hay una clave gratuita de Gemini configurada, se puede pedir una interpretación de la imagen. Hay que confirmarlo: esa imagen sí sale del navegador y no se guarda en este prototipo.
6. **Versión clásica** abre el formulario sin agente: número, sumario literal, tipo, autor, fechas.
7. **Atención al ciudadano** muestra los canales públicos de la Oficina de Atención Ciudadana y arma un correo. Este prototipo no tiene bandeja ni base de datos.

Debajo de cada resultado está el enlace al expediente en el registro oficial. Conviene verificar ahí el texto y el estado.

Ejemplos que muestran la diferencia:

- `¿Cuáles son los últimos proyectos ingresados para aplicar en el barrio de Villa Crespo?`
- `No puedo pagar el alquiler`
- `Proyecto de ley de transporte de este año`
- `Declaraciones de Grillo sobre teatro`
- `Expediente 3509-D-2026`

## Qué hace el agente

Si hay `GEMINI_API_KEY`, un ciclo de hasta tres rondas le pide a Gemini que elija una herramienta por vez: interpretar la frase, resolver un autor o una comisión, y buscar por sumario, por número o por ley. El servidor rechaza la oración completa antes de que llegue al registro. La explicación y la traza salen de lo que devolvieron las herramientas, no de un texto libre del modelo. Las tres acotaciones (comuna, calle, última semana) las confirma la persona.

Sin la clave, esa selección no corre. La pantalla lo dice y resuelve el intérprete determinístico, que no llama a un modelo:

1. Normaliza la consulta (minúsculas, sin acentos).
2. Si hay un expediente (`3509-D-2026` o «expediente 3509 de 2026»), lo busca por número y año.
3. Si hay un número de ley (`ley 6292`) y no es «proyecto de ley», busca la sanción, no la palabra «ley».
4. Detecta tipo (ley, resolución, declaración), año («este año», «el año pasado» o un año escrito), fechas, estado «en comisión» y si se pide algo sancionado.
5. Busca un tema en un léxico de lenguaje cotidiano → palabra de sumario. «no puedo pagar el alquiler» queda en `ALQUILER`. La frase larga se descarta a propósito.
6. Si nombra un barrio, lo lee como lugar de la Ciudad y lo asocia a su comuna. Villa Crespo queda en la Comuna 15. No lo toma como apellido.
7. Si dice «últimos» sin una fecha, lo marca como una recencia abierta. «Última semana» sí se traduce a un desde/hasta.
8. Si nombra a una diputada o un diputado («de la diputada La Blunda», «declaraciones de Grillo sobre teatro»), consulta el autocompletado público de autores y usa el id oficial. Una palabra que puede ser apellido o calle se busca en el sumario y se cruza con la composición actual e histórica. Si hay coincidencia, pregunta cuál de las dos.
9. Si nombra una comisión, resuelve su id de ubicación.
10. Llama al webservice con esos filtros, no con la oración original.
11. En paralelo, si la frase era larga, repite la búsqueda con el texto crudo y muestra las dos cantidades.
12. Si la muestra es amplia, propone hasta tres acotaciones hechas con la pregunta original: la comuna, una calle o la última semana.
13. Ordena la muestra. Baja, por ejemplo, «inconsciente colectivo» cuando la consulta era sobre el transporte.

Si la consulta es solo «proyecto de ley» o «el año pasado», no dispara una búsqueda enorme: pide un tema, un barrio, un autor, una comisión o un número.

El recorrido técnico, los modelos y qué corre en el navegador o en el servidor están en [docs/para-el-docente.md](docs/para-el-docente.md).

El ciclo está en `src/lib/agente/ciclo.ts`. El intérprete está en `src/lib/agente/interpretar.ts` y el armado de la búsqueda en `src/lib/legislatura/buscar.ts`. Las pruebas fijan la fecha en el 26 de noviembre de 2026 para que «este año» sea estable. La entrega del trabajo práctico está en [docs/entrega-tp.md](docs/entrega-tp.md).

### Voz e imagen

| Entrada | Dónde corre | Qué necesita |
| --- | --- | --- |
| Teclado | Servidor. Con clave, el modelo elige las herramientas. Sin clave, el intérprete | `GEMINI_API_KEY` solo para la selección |
| Voz | Navegador, Web Speech API, `es-AR` | Un navegador que la exponga y permiso de micrófono |
| Imagen con texto | Navegador, [Tesseract.js](https://github.com/naptha/tesseract.js) con el modelo `spa` | La primera vez descarga el modelo de idioma |
| Imagen sin texto | Opcional, API de Gemini | `GEMINI_API_KEY` |

«Escuchar» usa la síntesis de voz del navegador para leer la explicación y los primeros sumarios.

## De dónde salen los datos

Webservice público de la Secretaría Parlamentaria, sin clave:

`https://parlamentaria.legislatura.gob.ar/webservices/Json.asmx`

LegisBusca usa, entre otros:

- `GetExpedienteAvanzadaJson` para la búsqueda dirigida;
- `GetExpedienteByNroyAnio` para el número;
- `GetSancionNroDeLey` para una ley ya sancionada;
- `AutoCompletar.asmx` (`GetAutoresInternos`, `GetUbicaciones`, `GetEstados`) para los ids.

El parámetro `Sumario` es una frase contenida. No es un buscador de texto completo del proyecto ni una búsqueda semántica. Por eso el agente elige **una** palabra o una frase corta, y solo si la primera falla prueba una alternativa.

Cada consulta manda como máximo unas pocas peticiones, con tope de 12 resultados, un tiempo de espera de 18 segundos y un límite de 30 consultas por minuto por instancia. Hay una caché de 20 segundos para la misma pregunta. El identificador que viaja es `LegisBusca/0.1 (prototipo academico; consulta publica)`.

Nada de lo que se escribe se guarda. No hay cuentas ni base de datos.

## Infraestructura

### Lo que corre en la demo

```text
navegador
  voz (Web Speech API) y OCR (Tesseract.js, modelo spa)
        |
        v
Next.js en Vercel
  ciclo de herramientas ----con clave---->  Gemini, nivel gratuito
  intérprete fijo       ----sin clave---->  no llama a un modelo
        |
        v
webservice público de parlamentaria.legislatura.gob.ar
```

Recursos gratuitos que alcanzan para la demo:

- el hosting de Vercel en el plan hobby;
- el intérprete, que no tiene costo por consulta;
- la Web Speech API;
- Tesseract y sus datos de idioma, de código abierto;
- el webservice público de la Legislatura;
- la API de Gemini en su nivel gratuito, solo si alguien carga `GEMINI_API_KEY`.

Sin esa clave, la portada, la voz, el OCR y la búsqueda dirigida funcionan igual, y la pantalla avisa que la selección no corrió. Con la clave, el modelo elige las herramientas y no redacta la explicación: el texto se arma de nuevo a partir de los filtros, para que se pueda auditar. Si propone la oración completa como sumario, esa llamada se rechaza.

### Lo que esta demo no monta

Para un uso interno de la Legislatura, la misma idea se apoyaría en otra infraestructura. El ciclo de herramientas ya está; estas piezas no.

1. **Enrutador.** Un modelo detrás de [AI Gateway](https://vercel.com/docs/ai-gateway), o un modelo abierto alojado por la administración cuando el texto no pueda salir. Hoy la llamada, si hay clave, va directo a Gemini en el nivel gratuito.
2. **Índice propio.** El `LIKE` del sumario alcanza para la demo y falla con homónimos («colectivo», «locación» dentro de «colocación»). El paso siguiente es copiar los sumarios públicos a Postgres y sumar búsqueda de texto completo; embeddings solo si ese índice sigue sin alcanzar. No hace falta un vector store para traducir «no puedo pagar el alquiler».
3. **OCR y visión.** En el navegador alcanza para una carátula. La lectura de una imagen no es una herramienta del ciclo: es un pedido aparte y hay que confirmarlo. Un worker haría falta para lotes de PDF del expediente digital, que hoy el webservice no siempre expone.
4. **Observabilidad.** Registrar los filtros elegidos y si la persona abrió el expediente oficial. No registrar el audio ni la imagen. Con eso se puede medir si el léxico traduce bien, que es la evaluación que le importa a este trabajo.
5. **Identidad y trámites.** Quedan en la Oficina de Atención Ciudadana. Este prototipo no inicia expedientes ni guarda mensajes.

## Cómo correrlo

Hace falta Node 22.

```bash
npm ci
npm run dev
```

La aplicación queda en <http://127.0.0.1:3457>.

```bash
npm test          # intérprete, refinamiento y búsqueda con el registro simulado
npm run typecheck
npm run build
npm run prueba:api
```

`prueba:api` pega contra la app ya levantada. Para una instancia desplegada:

```bash
BASE_URL=https://legisbusca.vercel.app npm run prueba:api
```

Esa prueba sí habla con el webservice de la Legislatura. Las de `npm test` no.

Variables opcionales, en `.env.local` (hay un modelo en `.env.example`):

```bash
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash
```

## Despliegue

El proyecto es Next.js y está publicado en [legisbusca.vercel.app](https://legisbusca.vercel.app), con las funciones en la región `gru1` (São Paulo), la más cercana a Buenos Aires que ofrece el plan. El código no depende de esa región.

No hay secretos obligatorios. Si se carga `GEMINI_API_KEY`, se hace en las variables de entorno del proyecto, no en el repositorio.

## Límites

- El índice oficial es el sumario, no el articulado.
- El léxico cubre temas frecuentes de una consulta ciudadana, no todo el vocabulario parlamentario. Una palabra suelta se busca en el sumario. Si además coincide con un legislador, se muestran unas pocas fichas de cada lectura. No se piden todos los años de una persona: esa consulta al registro no responde.
- El autocompletado de autores devuelve también organismos. Se prefiere el apellido que coincide; puede haber homónimos.
- La voz depende del navegador. El OCR falla con fotos borrosas o con letra manuscrita.
- Los resultados son una muestra de hasta 12 expedientes, reordenada. El estado «sancionado» a veces no viene en la respuesta JSON del registro; cuando falta, se dice.
- Los horarios y teléfonos de atención se tomaron de la [ficha oficial](https://www.legislatura.gob.ar/seccion/oficina-de-atencion-ciudadana.html). Si esa ficha cambia, manda la ficha.

## Licencia

MIT. El contenido de los expedientes pertenece a su registro de origen.
