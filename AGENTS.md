# AGENTS.md

> Registro de Solicitudes de Atención al Ciudadano — sistema de gestión de ayudas de la Corporación Venezolana de Minería (CVM).

## Stack
- **Monorepo**: npm workspaces. Paquetes: `backend`, `frontend`.
- **Backend**: Node 20, Express + TypeScript, Prisma + PostgreSQL 16, JWT, Argon2, Multer, Zod, Pino, **ExcelJS** (exportación).
- **Frontend**: Vite + React 18 + TypeScript, Tailwind, shadcn/ui, TanStack Query, React Hook Form, Zod, Dexie (IndexedDB), vite-plugin-pwa, Apache ECharts, **date-fns** (fechas).
- **Sin Docker.** Postgres se instala y corre de forma nativa.

## Estructura
- `backend/` — API en `src/modules/<feature>/`. Punto de entrada: `src/server.ts` (usa `src/app.ts` para tests).
- `backend/prisma/` — schema, migraciones y `seed.ts`.
- `backend/uploads/` — archivos subidos (gitignored, nunca commitear).
- `backend/src/modules/audit/` — nuevo módulo de auditoría con GET paginado.
- `backend/src/modules/documentTypes/` — nuevo catálogo de tipos de documento y sus relaciones por tipo de ayuda.
- `frontend/src/features/<feature>/` — módulos por dominio (auth, census, users, documentTypes, audit).
- `frontend/src/components/audit/` — `AuditTimeline` (línea de tiempo accesible con filtros y paginación).
- `frontend/src/components/ui/` — primitivos de shadcn. Incluye `DataTable` reutilizable con orden accesible (`aria-sort`).
- `frontend/src/lib/api/client.ts` — Axios con `withCredentials` y refresh en 401.

## Setup (orden obligatorio)
1. Instalar Postgres 16 nativo (ver README por SO) y crear DB + usuario.
2. `cp .env.example .env` en la raíz. Llenar `DATABASE_URL`, `JWT_SECRET`, `JWT_REFRESH_SECRET`.
3. `npm install` en la raíz (instala ambos workspaces).
4. `npm run db:migrate` — corre Prisma migrate. **Debe ejecutarse desde `backend/`** (el script lo hace).
5. `npm run db:seed` — crea admin, tipos de procedencia, tipos de ayuda, áreas médicas/sociales/económicas/educacionales y tipos de documento. Imprime contraseña temporal en consola; rotar al primer login.
6. `npm run dev` — backend en `:4700`, frontend en `:4701` (Vite proxifica `/api` → `:4700`).

## Comandos clave
| Tarea | Comando (desde la raíz salvo indicación) |
|---|---|
| Dev | `npm run dev` |
| Migración nueva | `cd backend && npx prisma migrate dev --name <slug>` |
| Generar cliente Prisma | `cd backend && npx prisma generate` |
| Seed | `npm run db:seed` |
| Tests backend | `npm test --workspace=backend` |
| Test focalizado | `cd backend && npx vitest run src/modules/census/census.service.test.ts` |
| Tests frontend | `npm test --workspace=frontend` |
| Build prod | `npm run build` |
| Lint | `npm run lint` |
| Formato | `npm run format` |

## Convenciones del proyecto
- **Idioma**: todo el código visible para el usuario en español (`lang="es"`). Mensajes, validaciones, etiquetas, estados.
- **Roles**: `ADMIN` y `OPERATOR`. Endpoints sensibles van con `requireRole('ADMIN')` en `backend/src/middlewares/role.ts`. `PATCH /census/:id` (edición de solicitud) está disponible para **ADMIN y OPERATOR**; en el front el guardado pasa por un **paso de confirmación con el diff antes/después** antes de llamar a `updateCensus`. `DELETE /census/:id` (borrado físico) es **solo ADMIN**.
- **Errores**: respuesta uniforme `{ error: { code, message, details } }`. Handler global en `middlewares/error.ts`.
- **Schemas Zod**: duplicados en `backend/src/modules/*/<feature>.schema.ts` y `frontend/src/lib/schemas/`. **Si modificas uno, replica en el otro** (no hay paquete compartido todavía).
- **Lista de solicitudes**: `listCensus` devuelve por fila `hasCedula` (existe `idDocumentPath`) y `hasCarta` (existe un `CensusDocument` con `DocumentType.code = REQUEST_LETTER`), además de `_count.documents`. La tabla muestra la cantidad de documentos y badges C.I./Carta.
- **Detalle de solicitud** (`CensusDetailPage`): documentos en una sección compacta con subida múltiple por tipo (selecciona el tipo → adjunta → cambia tipo por archivo si hace falta); el **pago** se confirma como paso (diálogo "Confirmar pago" → `PATCH /census/:id/payment` con `paymentStatus: PAGADO`), nunca se edita inline; si ya hay estatus de pago (p. ej. carga masiva) solo se muestra en el resumen.
- **Edición de solicitud** (`EditCensusDialog`, ADMIN y OPERATOR): usa `censusFormSchema` y `updateCensus`. Incluye la **fecha de registro**. Al enviar el formulario **no guarda directo**: muestra un paso de **"Confirmar cambios"** que lista los campos modificados (`Campo: valor anterior → valor nuevo`, IDs resueltos a nombres); recién al confirmar llama a `updateCensus`. Si no hay cambios, avisa y no envía. Cada campo modificado queda auditado como `UPDATE_CENSUS` (`payload.fields`).
- **Eliminar solicitud** (solo ADMIN): botón "Eliminar" en el detalle con confirmación → `DELETE /census/:id`. Borrado **físico** (la fila y sus `CensusDocument` en cascada, más los archivos en disco best-effort). Como desaparece la fila, el conteo de `listCensus` (`meta.total`), `stats` y la consulta pública bajan automáticamente. Registra `DELETE_CENSUS` con `{ fileNumber, applicantName, applicantIdNumber }`.
- **Fechas**: usar **date-fns** (v4) para formatear/parsear. `formatDate`/`formatDateTime` en `lib/utils.ts` (`dd/MM/yyyy` y `dd/MM/yyyy, HH:mm`). El input de fecha del wizard/detalle es `type="date"` (`yyyy-MM-dd`); se convierte a ISO con `dateInputToIso` y de Date a input con `toDateInputValue` (`lib/schemas/census.ts`). No parsear fechas a mano.
- **Editar fecha de registro desde listados**: en `CensusListPage` y `AdminDashboardPage` cada fila tiene un botón que abre `EditDateDialog` (reusa `updateCensus` con `{ registrationDate }`); el botón detiene la propagación para no disparar la navegación de la fila. Invalida `['census']` y `['stats']`.
- **No commitear** sin pedido explícito del usuario. Tampoco modificar configuración de git.
- **No agregar comentarios** en código salvo que el usuario lo pida.
- **Auditoría**: usar `writeAudit` en TODA mutación sensible (cambio de estatus, edición de campos, upload/delete de documentos, cambios de pago, login). Los cambios a múltiples campos se persisten como `payload: { fields: { nombre: { from, to } } }` para reconstruir la línea de tiempo en el front.

## Validaciones críticas (no debilitar)
- **Cédula / SITUR**: regex de número `cedulaRegex = /^[VENE]-\d{6,8}$/i`. Acepta V, E, N (venezolano, extranjero, naturalizado). Para **consejos comunales** se acepta el identificador **SITUR** con formato `C-\d{9}` (`siturRegex`). Además se aceptan los centinelas `N/A` (No Aplica) y `N/P` (No Posee) en `applicantIdNumber`/`beneficiaryIdNumber` vía `idNumberRegex = /^([VENE]-\d{6,8}|C-\d{9}|N\/A|N\/P)$/i` (`auth.schema.ts`, espejo en `frontend/src/lib/schemas/census.ts`). La consulta pública usa `cedulaOrSiturRegex = /^([VENE]-\d{6,8}|C-\d{9})$/i` (no busca por centinelas). La importación normaliza variantes de SITUR (`C123456789`, `c 123456789` → `C-123456789`).
- **Montos**: en el wizard/detalle, `amountUsd`, `amountBs` y `paymentRate` aceptan formato español e inglés (`1.234,56`, `2,423,846.87`, `1234,56`, `1234.56`) y se normalizan a `1234.56` antes de enviar. Helper `normalizeDecimalInput`/`isValidDecimalInput` (`backend/src/lib/decimal.ts` y `frontend/src/lib/schemas/census.ts`). Máx. 4 decimales. Los errores se muestran inline y, al enviar con campos inválidos, se muestra un aviso y se salta al paso correspondiente (`onInvalid`).
- **Uploads**: máx 10 MB, mime `pdf|jpeg|jpg|png|webp`. Nombre en disco = UUID (nunca usar `originalname`). Carpetas: `ids/{yyyy}/{mm}/`, `invoices/{yyyy}/{mm}/`, `medical/{censusId}/`.
- **N° de expediente**: formato `OAC-NNNN-YYYY` (ej. `OAC-0001-2026`) con **sufijo excepcional opcional** `OAC-NNNN-<n>-YYYY` (ej. `OAC-0309-1-2026`) para casos traspapelados. Regex `FILE_NUMBER_REGEX = /^OAC-\d{4}(?:-\d+)?-\d{4}$/i` (se normalizan espacios y mayúsculas). Autogenerable vía `GET /api/v1/census/next-file-number`; el generador nunca produce sufijos (son manuales/import) y calcula el siguiente con el máximo de secuencia base del año. Reinicia por año. Único, sobrescribible por admin. La consulta pública acepta ambos formatos.
- **Sexo**: enum `Sex { MASCULINO, FEMENINO, NO_APLICA }`. Obligatorio en solicitante y beneficiario. `NO_APLICA` se usa en proyectos/entes que no tienen sexo (importación mapea `N/A`/`No aplica` a `NO_APLICA`).
- **Procedencia**: catálogo `OriginType` con flag `requiresSite`. Si `requiresSite` es true (Interno), el campo `siteId` es obligatorio y apunta al catálogo `Site` (procedencias internas/sedes). Si es false (Externo), el campo `externalOriginId` apunta al catálogo `ExternalOrigin` (procedencias externas). `originDetail` es texto libre opcional (comunidad).
- **Beneficiario**: si `beneficiarySameAsApplicant` es false, los campos `beneficiaryName`, `beneficiaryIdNumber` (regex cédula) y `beneficiarySex` son obligatorios.
- **Tipo de ayuda**: catálogo `AidType`. **Área de ayuda**: catálogo `AidArea` FK a `AidType`. Si el área tiene `requiresDetail` true, `aidAreaOther` es obligatorio. Validación en service de que el área pertenece al tipo seleccionado.
- **Documentos (opcionales)**: añadir documentos **no es obligatorio** en la creación. `AidTypeDocumentType` declara qué `DocumentType.code` es `required: true` para cada `aidTypeId`, pero esa marca se usa solo como **recomendación** en el wizard y el detalle; el backend ya no exige ningún archivo al crear (se retiró `MISSING_REQUIRED_DOCUMENT`). Todos los documentos pueden adjuntarse después desde el detalle. La **carga masiva** tampoco adjunta ni exige documentos.

## Modelo de datos
### Tablas
- `User`, `OriginType`, `Site`, `ExternalOrigin`, `AidType`, `AidArea`, `DocumentType`, `AidTypeDocumentType`, `Census`, `CensusDocument`, `AuditLog`.
- `CensusDocument` tiene `kind: DocumentKind` (retrocompatibilidad) Y opcional `documentTypeId` apuntando a `DocumentType` (preferido).
- `AuditLog`: `userId`, `action`, `entity`, `entityId`, `payload` (Json), `createdAt`. FK formal a `User` con `onDelete: SetNull`.
- `AuditLog` registra: login, cambios de estatus, cambios por campo, uploads, deletes, CRUD de catálogos. **No omitir** `audit.service.writeAudit()` en acciones sensibles.

### Catálogos (data-driven, editables por admin)
- **OriginType**: `name` único, `requiresSite` (boolean). Seed: Interno (requiresSite=true), Externo (requiresSite=false).
- **Site**: `name` único. Sedes físicas (procedencias internas). Seed vacío (las crea el admin o el import).
- **ExternalOrigin**: `name` único. Procedencias externas (comunidades, organismos). Seed vacío (las crea el admin o el import).
- **AidType**: `name` único. Seed: Social, Económica, Médica, Educacional.
- **AidArea**: FK a `AidType`, `name`, `requiresDetail` boolean. Seed: 28 áreas médicas + 5 sociales + 5 económicas + 5 educacionales. @@unique([aidTypeId, name]).
- **DocumentType** (nuevo): `name` único, `code` único, `requiredByDefault` boolean. Seed: ID_DOCUMENT, INVOICE, MEDICAL_REPORT, PROOF_OF_DELIVERY, SCHOLARSHIP_DOC, HOUSING_DOC, ECONOMIC_PROOF, REQUEST_LETTER (Carta de solicitud, obligatorio para todos los tipos de ayuda).
- **AidTypeDocumentType** (nuevo): PK compuesta (aidTypeId, documentTypeId), `required: boolean`. Seed: por cada AidType declara qué códigos de DocumentType son obligatorios.

### Census (campos clave)
- `fileNumber` (OAC-NNNN-YYYY), `registrationDate` (seleccionable en el wizard con input `type="date"`; por defecto hoy; editable desde el detalle).
- **Solicitante**: `applicantName`, `applicantIdNumber`, `applicantSex` (Sex).
- **Procedencia**: `originTypeId` (FK OriginType), `siteId?` (FK Site), `externalOriginId?` (FK ExternalOrigin), `originDetail?` (texto libre).
- **Beneficiario**: `beneficiarySameAsApplicant` (default true), si false → `beneficiaryName?`, `beneficiaryIdNumber?`, `beneficiarySex?`.
- **Ayuda**: `aidTypeId` (FK AidType), `aidAreaId` (FK AidArea), `aidAreaOther?` (obligatorio si área requiere detalle), `aidDescription`.
- **Estatus**: `aidStatus` (enum `ATENDIDO`, `EN_PROCESO`, `EN_EVALUACION`, `REMITIDO`, `CERRADO`, `NO_PROCEDE`), `aidProvider`, `aidObservation`, `amountUsd`, `amountBs`.
- **Pago**: `paymentRate`, `paymentDate`, `paymentStatus`, `invoicePath`.
- **Documentos**: columna `idDocumentPath` + filas `CensusDocument` (kind MEDICAL/INVOICE).
- **Campos administrativos** (importados o manuales, opcionales): `applicantType` (TIPO DE SOLICITANTE), `personnelType` (TIPO DE PERSONAL), `managementMode` (MODALIDAD DE GESTION), `cooperatingEntity` (ENTE U ORGANISMO COOPERANTE), `responsibleName` (RESPONSABLE original, texto; `createdById` sigue siendo quien registra), `invoiceNote` (FACTURA, descripción; `invoicePath` es el archivo en disco).
- FKs: `createdById` → User.

## Auditoría y línea de tiempo
- **Backend** `audit.service.ts`: `writeAudit(entry)` y `listAudit(query)`. `listAudit` admite filtros `entity`, `entityId`, `action`, `userId`, `from`, `to`, `page`, `limit` e incluye `user: { id, username, fullName }`.
- **Endpoint**: `GET /api/v1/audit` autenticado.
- **Acciones** registradas: `CREATE_CENSUS`, `UPDATE_CENSUS` (con `payload.fields: { campo: { from, to } }`), `DELETE_CENSUS` (con `{ fileNumber, applicantName, applicantIdNumber }`), `CHANGE_STATUS`, `UPDATE_PAYMENT` (idem), `UPLOAD_DOCUMENT`, `DELETE_DOCUMENT`, `EXPORT_CENSUS`, `LOGIN`, `LOGOUT`, `CREATE_USER`, `UPDATE_USER`, `CREATE_CATALOG_ITEM`, `UPDATE_CATALOG_ITEM`.
- **Frontend**: `<AuditTimeline entityId={censusId} />` en `components/audit/`. Muestra la línea de tiempo con icono por acción, descripción humana del cambio, usuario y timestamp relativo. Filtros por tipo de evento, paginación.

## Offline (PWA)
- Service Worker vía `vite-plugin-pwa`, runtime caching gestionado por Workbox.
- IndexedDB (Dexie) con stores: `census_drafts`, `pending_mutations`, `cached_catalogs`, `cached_file_numbers`.
- Toda mutación lleva `idempotencyKey` (UUID cliente) para evitar duplicados al sincronizar.
- Drenado de cola automático al detectar `online` + botón "Sincronizar ahora" en `SyncIndicator`.
- Estrategia: `NetworkFirst` para `GET /census/*`, `CacheFirst` para `GET /api/v1/catalogs/*` y `GET /api/v1/document-types/*` (cambian rarísimo), nunca cachear `POST/PATCH`, ni `/api/v1/stats/*`, ni `/api/v1/audit/*`.

## Catálogos (backend → `src/modules/catalogs/`)
- Módulo Express con rutas `GET /api/v1/catalogs/origin-types`, `/sites`, `/external-origins`, `/aid-types`, `/aid-areas?typeId=`. Todos autenticados.
- Los `GET` de listado devuelven por elemento `usageCount` (nº de `Census` que lo referencian) y, para `aid-types`, `areaCount` (nº de `AidArea` hijas). Implementado con `_count` de Prisma.
- **Casos de un elemento**: `GET /api/v1/catalogs/:kind/:id/cases` (kind ∈ `origin-types|sites|external-origins|aid-types|aid-areas`) devuelve `{ data: { total, items } }` con las solicitudes clasificadas con ese elemento (máx. 500; `total` es el conteo real). Sirve para identificar duplicados antes de eliminar. kind inválido → `400 INVALID_KIND`.
- POST/PATCH de cada catálogo requiere `requireRole('ADMIN')`. No hay DELETE físico: se usa flag `active` con default `true`.
- **DELETE** (`DELETE /catalogs/<colección>/:id`, ADMIN): solo permite eliminar si el elemento **no está referenciado** por registros (`Census`) o, en el caso de `aid-types`, si no tiene `AidArea` hijas. Si está en uso → `AppError(409, 'IN_USE' | 'HAS_CHILDREN')` con el conteo. Registra `DELETE_CATALOG_ITEM`.
- **Frontend** (`CatalogsPage`): columna **"Casos"** con el conteo (clic → `CatalogCasesDialog`, que lista las solicitudes y enlaza a cada detalle); columna "Áreas" en tipos de ayuda. El botón de eliminar queda **deshabilitado** cuando el elemento tiene casos o áreas hijas.
- Cada creación/actualización registra `writeAudit(action: 'CREATE_CATALOG_ITEM' | 'UPDATE_CATALOG_ITEM')`.
- **Validaciones cruzadas en census service** (no en Zod, porque requieren BD): el área debe pertenecer al tipo de ayuda seleccionado; si `originType.requiresSite` → `siteId` obligatorio; si `aidArea.requiresDetail` → `aidAreaOther` obligatorio; `AidTypeDocumentType` con `required: true` → `documentTypeId` obligatorio (frontend lo valida y backend lo confirma).

## Carga masiva (backend → `src/modules/import/`)
- Dependencia: `csv-parse` (workspace backend).
- `POST /api/v1/import/census` (ADMIN, multipart `file`): importa solicitudes desde un **CSV o XLSX**. El delimitador del CSV se autodetecta (`,` `;` `\t`); el XLSX se lee con `xlsx` eligiendo la hoja con más encabezados reconocidos. Devuelve `{ data: { successCount, errorCount, errors: [{ row, message }] } }`. El encabezado se detecta como la fila con más columnas reconocidas (tolera filas de título/preámbulo). Auto-crea catálogos que falten: sedes (`Site`), procedencias externas (`OriginType`) y áreas (`AidArea`); los reutiliza en importaciones posteriores.
- `GET /api/v1/import/template` (ADMIN): descarga la plantilla CSV con los encabezados esperados.
- **Mapeo de encabezados** (normalizado sin tildes/espacios): ver `HEADER_MAP` en `import.service.ts`. Columnas: FECHA, NRO DE EXPEDIENTE, SOLICITANTE, CÉDULA DE IDENTIDAD, TIPO DE SEXO SOLICITANTE, BENEFICIARIO, TIPO DE SEXO BENEFICIARIO, PROCEDENCIA, TELÉFONO, TIPO DE SOLICITANTE, TIPO DE PERSONAL, TIPO DE AYUDA, DESCRIPCION, ESPECIALIDAD, NO PROCEDE, MODALIDAD DE GESTION, ENTE U ORGANISMO COOPERANTE, PROVEEDOR, OBSERVACION, RESPONSABLE, MONTO $, MONTO BS, TASA, FECHA DE PAGO, ESTATUS, FACTURA.
- Reglas: cédula obligatoria con `idNumberRegex` (se normaliza: espacios, puntos, prefijo `C.I.`, y los centinelas `N/A`/`No aplica` → `N/A`, `N/P`/`No posee` → `N/P`); sexo normaliza M/F/MASCULINO/FEMENINO y `N/A` → `NO_APLICA`; `fileNumber` se normaliza (sin espacios, mayúsculas) y admite sufijo extra; `TIPO DE SOLICITANTE` = INTERNO → `PROCEDENCIA` es la **sede** (se auto-crea en catálogo `Site` y se asigna `siteId`, alimenta las stats por sede; si la sede viene vacía la fila se conserva con `siteId` null, caso de datos históricos incompletos); `TIPO DE SOLICITANTE` = EXTERNO → `PROCEDENCIA` se auto-crea en el catálogo `ExternalOrigin` (catálogo separado) y se asigna `externalOriginId`; `TIPO DE AYUDA` se clasifica a Médica/Social por palabra clave y el valor original va a `aidAreaOther`; `ESPECIALIDAD` faltante se auto-crea como área del tipo mapeado; `ESTATUS`/`NO PROCEDE` alimentan `aidStatus` y `paymentStatus` (`CERRADO`/`CERRADA` se importan como `CERRADO`; `REMITIDO`/`REMITIDA` como `REMITIDO`); montos en formato español o inglés (`5.000,00`→5000, `2,423,846.87`→2423846.87); `fileNumber` presente se usa **tal cual** (nunca se reemplaza; si no es `OAC-NNNN-YYYY` la fila se rechaza), solo se autogenera si la celda está vacía.
- Frontend: `ImportPage` en `/admin/import` (subida, resumen, descarga de errores).

## Exportación (backend → `src/modules/export/`)
- Dependencia: `exceljs`. Plantilla runtime: `backend/assets/oac-export-template.xlsx` — encabezado (título "DATA GENERAL" + 30 columnas + logos) con estilos y una fila de datos vacía para copiar estilos, **sin datos** (derivada de `test/DATA DE CASOS OAC- 2026 (3).xlsx`; nunca versionar el archivo con datos). **Si cambia la plantilla, regenerar el asset.**
- `GET /api/v1/export/census` (autenticado, **ADMIN y OPERATOR**): genera un `.xlsx` y lo descarga (`Content-Disposition`). Registra `EXPORT_CENSUS`.
- El servicio (`export.service.ts`) lee la plantilla, localiza la fila de encabezados (`NRO`), y **reconstruye** el libro conservando la hoja `DATA CASOS 2026` con su encabezado (título "DATA GENERAL" + logos), anchos de columna, altos de fila y estilos copiados de la plantilla; escribe **solo** las filas de datos por debajo de los encabezados y una fila `Total` (conteos). No copia pivotes/gráfico del original.
- **Mapeo** (30 columnas, en orden): `NRO` (secuencial), `FECHA`=`registrationDate`, `NRO DE EXPEDIENTE`, `SOLICITANTE`, `CÉDULA DE IDENTIDAD` (incluye SITUR), `TIPO DE SEXO SOLICITANTE`, `BENEFICIARIO` (N/A si es el mismo), `TIPO DE SEXO BENEFICIARIO`, `PROCEDENCIA` (sede/Externo/detalle), `TELÉFONO`, `TIPO DE SOLICITANTE`, `TIPO DE PERSONAL`, `TIPO DE AYUDA`=`aidAreaOther`, `DESCRIPCION`, `ESPECIALIDAD`=`aidArea.name`, `NO PROCEDE`=`aidStatus`, `MODALIDAD DE GESTION`, `ENTE U ORGANISMO COOPERANTE`, `PROVEEDOR`, `OBSERVACION`, `RESPONSABLE`, `MONTO $`=`amountUsd` (numérico), `MONTO BS`=`amountBs`, `TASA`=`paymentRate`, `FECHA DE PAGO`, `MES PAGADO` (mes de pago, español), `ESTATUS`=`paymentStatus`, `FACTURA`=`invoiceNote`, `N° DE PUNTO DE CUENTA` (vacío; no existe en BD), `MES` (mes de registro).
- Montos/fechas como celdas numéricas/fecha (no texto). Todos los registros, incluidos `NO PROCEDE`.
- **Frontend**: `frontend/src/features/export/export.api.ts` (`downloadCensusExport`) y botón **"Exportar a Excel"** en el encabezado de `CensusListPage`.

## Tipos de documento (backend → `src/modules/documentTypes/`)
- Módulo Express con rutas `GET /api/v1/document-types?aidTypeId=`, `POST /api/v1/document-types`, `PATCH /api/v1/document-types/:id`, `POST /api/v1/document-types/links`, `PATCH/DELETE /api/v1/document-types/links/:aidTypeId/:documentTypeId`. Todas autenticadas; POST/PATCH requieren ADMIN.
- `GET /api/v1/document-types?aidTypeId=<id>` devuelve el catálogo global con `requiredForAidType: boolean` que indica cuáles son obligatorios para ese aidType.
- Mismas reglas de auditoría que `catalogs/`.
- **Frontend**: `useQuery(['documentTypes', aidTypeId])` lo carga al seleccionar tipo de ayuda. Wizard y detalle lo usan para renderizar uploaders dinámicos.

## Gráficos (ECharts)
### Stack
- **Instalación**: `npm install echarts` en el workspace frontend.
- **Importación tree-shakeable** (minimiza bundle): `echarts/core` + `BarChart / PieChart / LineChart` de `echarts/charts` + `GridComponent / TooltipComponent / LegendComponent / TitleComponent` de `echarts/components` + `CanvasRenderer` de `echarts/renderers`. Tipo `ComposeOption` para tipado estricto de opciones.
- **Wrapper** `frontend/src/components/charts/EChart.tsx`:
  - `echarts.init(divRef)` en `useEffect` de montado.
  - `chart.setOption(option)` al cambiar datos (vía `useEffect` dependiente de `option`).
  - `ResizeObserver` sobre el contenedor → `chart.resize()` (responsive).
  - `chart.dispose()` en cleanup del `useEffect` (libera recursos, evita fugas de memoria — tal como indica la doc oficial).
- **Página** `frontend/src/pages/ChartsPage.tsx`:
  - Ruta `/charts`, accesible por todo usuario autenticado.
  - Filtro de rango de fechas (from/to) que alimenta `GET /api/v1/stats/summary`.
  - KPIs de pagos: Pagado USD, Pendiente USD, Pagado Bs., Pendiente Bs. **No se muestran totales** (ni conteo total ni monto total).
  - **Gastos (pagado vs. pendiente)**: Barras **agrupadas** (no apiladas) **por tipo de ayuda** (`byAidType`), **por procedencia general** (`byOriginType`, interna/externa) y **mensual** (`monthlyAmounts`), con series Pagado/Pendiente en USD y Bs. (doble eje). `makeExpenseOption` es la función común; `makeMonthlyOption` la reutiliza.
  - **Moneda única por registro**: cada solicitud cuenta en **una sola** moneda: si tiene monto en Bs. (`amountBs IS NOT NULL`) → Bs.; si no → USD. Así un registro con ambos montos no se duplica en USD y Bs. (evita doble conteo).
  - **Proyecto** (sección dedicada): si existe un `AidType` llamado "Proyecto" (búsqueda case-insensitive), el backend devuelve `proyecto` con su desglose pagado/pendiente (USD y Bs.), su conteo y su serie mensual propia (`proyecto.monthly`). El front lo muestra **completamente separado** del resto, con KPIs y su gráfica mensual. Si no existe el tipo, `proyecto` es `null` y la sección no aparece.
  - Gráficos de frecuencia (conteo): Pie de procedencias (por tipo), Bar de sedes más frecuentes (internas), Pie de procedencias externas, Bar horizontal de áreas/especialidades más atendidas, Pie por tipo de ayuda.
  - Paleta CVM: `['#638c3a', '#1e3a6b', '#E8DCC4', '#C98A2B', '#3F8F4F', '#B23A3A', '#8FA463', '#4A6FA5']`.
  - Estado vacío: "Sin datos en el rango seleccionado".
- **Endpoint backend**: `GET /api/v1/stats/summary?from=&to=` → `{ byOriginType[], bySite[], byExternalOrigin[], byAidType[], topAidAreas[], monthlyAmounts[], proyecto|null, totals }`. `byOriginType` y `byAidType` incluyen `{ name, count, pagadoUsd, pendienteUsd, pagadoBs, pendienteBs }`; `proyecto` = `{ name, count, pagadoUsd, pendienteUsd, pagadoBs, pendienteBs, monthly[] }`. Implementación con Prisma `groupBy` (conteos) + `$queryRaw` (`date_trunc('month', registrationDate)` y agregados `CASE WHEN paymentStatus = 'PAGADO'`). Las sumas distinguen **pagado vs pendiente** (`paymentStatus = 'PAGADO'` vs `IS DISTINCT FROM 'PAGADO'`) en USD y Bs., de modo que `pagado + pendiente = total` por grupo. **Se excluye** `aidStatus = NO_PROCEDE` (no forma parte de la estadística) y `paymentStatus = ANULADO`. `from` y `to` aceptan tanto `YYYY-MM-DD` como ISO completo: se detecta el formato y se ajusta el fin del día a `T23:59:59.999Z`.
- **PWA**: `/stats/*` sin caché (NetworkOnly); los catálogos que alimentan los selects del wizard se cachean con CacheFirst via Workbox.
- **Nav**: enlace "Gráficos" en `InstitutionalHeader` (todos los usuarios autenticados).

## Branding CVM (no cambiar sin pedido)
Colores en `frontend/tailwind.config.ts`:
- `primary` `#638c3a` (verde olivo) — botones primarios.
- `secondary` `#1e3a6b` (azul marino) — títulos, logo.
- `accent` `#E8DCC4` (crema) — destacados.
- `background` `#FAF8F2` — fondo general.
- Fuente títulos y cuerpo: Georama.

El header (`InstitutionalHeader.tsx` y `LoginPage.tsx`) muestra el título del sistema **"Registro de Solicitudes de Atención al Ciudadano"** debajo del sub-header "Corporación Venezolana de Minería". Carga los logos desde `frontend/public/branding/`. Nombres esperados:
- `logo_ministerio.png` (ente padre, izquierda)
- `logo_cvm.png` (CVM, derecha)

Si falta alguno, se muestra un placeholder con iniciales sobre fondo `secondary`. Ver `frontend/public/branding/README.md` para iconos PWA opcionales.

El PWA manifest (`frontend/vite.config.ts`) usa:
- `name: 'Registro de Solicitudes CVM'`
- `short_name: 'Solicitudes CVM'`
- `description: 'Registro de Solicitudes de Atención al Ciudadano · Corporación Venezolana de Minería'`

## Trampas conocidas
- **Postgres no es Docker**: si un agente intenta `docker-compose up`, fallará. Las instrucciones nativas están en el README.
- **Prisma client regenerado**: tras cambiar `schema.prisma`, correr `npx prisma generate` antes de `npm run dev` o el backend no reconocerá los tipos.
- **Multer + JSON**: el endpoint `POST /census` espera `multipart/form-data`, no JSON. El cliente Axios debe usar `FormData`.
- **Refresh token**: se guarda en cookie `httpOnly` `sameSite=strict`. El `access` va en memoria (Zustand), **no en localStorage**.
- **Archivos en `uploads/`**: nunca versionar. Si un agente hace `git add .` sin revisar, los documentos de los censados se filtran al repo.
- **CORS**: `CORS_ORIGIN` en `.env` debe coincidir exactamente con el origen del frontend (incluyendo puerto) o el refresh silencioso falla.
- **Puerto 4700 ocupado en Windows**: si el dev server no arranca, buscar `node.exe` en el Administrador de tareas o cambiar `PORT` en `.env`.
- **F5 en producción**: el access token está en memoria (Zustand). `RequireAuth` invoca `POST /auth/refresh` con la cookie httpOnly antes de cualquier render. El refresh devuelve `{ accessToken, user }` y `RequireAuth`/el interceptor guardan **ambos** (`setSession`/`setUser`); sin el `user`, `RequireAdmin` y el nav del header quedan en blanco tras F5. Si la cookie está vencida, redirige a `/login`.

## Consulta pública (backend → `src/modules/public/`)
- Endpoint **público** (sin `requireAuth`): `GET /api/v1/public/consulta?q=<cédula|N° expediente>`. Rate limit ~20/min/IP (mismo shape `{ error: { code, message } }` que login).
- `q` con formato `OAC-NNNN-YYYY` → busca por `fileNumber` (único). `q` con formato cédula (`cedulaRegex`) → busca el registro más reciente por `applicantIdNumber`.
- Formato inválido → `400 INVALID_QUERY`; no encontrado → `404 NOT_FOUND` con **mensaje genérico** (anti-enumeración).
- **Privacidad**: responde solo `{ fileNumber, aidStatus, aidObservation, aidType.name, aidArea.name, updatedAt }`. Nunca nombre, cédula, montos ni documentos.
- **Frontend**: ruta pública `/consulta` (`pages/ConsultaPage.tsx`, fuera de `RequireAuth`). Enlazada desde `LoginPage`. Header público compartido en `components/layout/PublicHeader.tsx`.

## Producción (despliegue bajo subpath `/oac/`)
- **URL**: la SPA se sirve en `https://cvm.com.ve/oac/`. Todo deriva de `import.meta.env.BASE_URL`:
  - Vite `base: '/oac/'` (`frontend/vite.config.ts`).
  - `frontend/src/lib/api/config.ts` → `API_BASE = <BASE_URL>api/v1` (en prod `/oac/api/v1`), `ROUTER_BASENAME = '/oac'` (usado en `BrowserRouter basename`).
  - Assets de branding se referencian con `import.meta.env.BASE_URL + 'branding/…'`.
  - PWA manifest: `start_url: '/oac/'`, `scope: '/oac/'`, `navigateFallback: '/oac/'`.
- **API**: el frontend llama a `/oac/api/v1/…`. El reverse proxy debe mapear `/oac/api/*` → backend `:4700/api/*` (quitando el prefijo `/oac`). El backend sigue montado en `/api/v1`.
- **Cookie refresh**: en producción `COOKIE_PATH` debe coincidir con el path que ve el navegador, p. ej. `/oac/api/v1/auth` (ver `backend/src/config/env.ts` y `auth.service.ts`). Si no coincide, el refresh silencioso falla.
- **CORS**: `CORS_ORIGIN` debe ser el origen exacto del frontend. En producción same-origin no aplica, pero en dev/pantallas separadas sí.
- **Ejemplo Nginx**:
  ```nginx
  location /oac/api/ {
      proxy_pass http://127.0.0.1:4700/api/;   # quita /oac
      proxy_set_header Host $host;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
  location /oac/ {
      alias /var/www/oac/;      # contenido de frontend/dist/
      try_files $uri $uri/ /oac/index.html;
  }
  ```
- **Build**: `npm run build` → `frontend/dist/` (subir a `/oac/`) + backend con `NODE_ENV=production`.
- **Dev local**: con `base: '/oac/'` el dev server sirve en `http://localhost:4701/oac/`; el proxy de Vite reescribe `/oac/api` → `:4700/api`.

## Verificación antes de commitear (no commitear a menos que el usuario lo pida)
1. `npm run lint` — limpio.
2. `npm run build` — sin errores en ambos workspaces.
3. `npm test` — todos los tests pasan.
4. Probar manualmente login → crear solicitud (con todos los tipos de ayuda) → cambiar estatus → adjuntar documentos por tipo → revisar línea de tiempo.
