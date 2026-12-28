# 12 — Esqueleto .NET 10 del workflow «propuesta-first» (listas de asistencia ≤5 páginas)

> **Alcance:** esqueleto técnico concreto para implementar el workflow de `11_decisiones_cerradas_workflow.md` sobre .NET 10. No repite el diseño funcional: fija proyectos, contratos, clases, persistencia de propuesta, commit transaccional, integración con los flujos existentes y pruebas.
>
> **Regla de evidencia:** las columnas de `core.*` son las verificadas en el esquema real entregado y en los repositorios citados; no se inventan columnas nuevas para `core.*`. Las tablas `ocr.proposal` / `ocr.proposal_item` y las clases .NET son **propuestas nuevas** de este documento.

---

## 0. Reglas duras que el esqueleto debe hacer cumplir

1. **Todo es propuesta.** Ninguna etapa de extracción, contraste o matching escribe en `core.*`. La única escritura a `core.*` ocurre en `ProposalCommitter`, después de que un usuario con rol `sectorista` apruebe la propuesta.
2. **Una subida = una reunión.** `codigo_reunion` no es único ni se usa como identidad. El modo es `existing` (reunión preseleccionada desde la vista de reuniones) o `new` (propuesta de reunión nueva).
3. **Capa 1 / Capa 2.** El VLM extrae cabecera y filas; el LLM recibe todos los datos y emite `ConfidenceNote` (estado por campo, recomendación, confianza, nota); no re-extrae. Tesseract/OpenCV/reglas son evidencia.
4. **Matching determinístico.** DNI vía `dni_hmac` exacto tiene prioridad absoluta; luego alias, nombre normalizado con `core.normalizar_ref`, membresía y fuzzy. Guardia de tipo persona/organización. Umbrales confirmados de `scripts/matriz/match_actores.py` y `scripts/matriz/detectar_duplicados.py`.
5. **Duplicados a HITL.** Se advierten; la UI ofrece enlazar existente, crear nuevo, fusionar en existente, mantener separado o rechazar. La fusión se deriva a `fusionarActor` con parámetros de control de usuario.
6. **Participante.** `core.reunion_participantes.institucion_uid` es un actor de organización/institución o `null`; nunca organización e institución a la vez. La UI muestra separados y ambos visibles los formularios «Actor de institución» y «Actor de organización».
7. **PII.** El DNI se puede guardar al aprobar: `dni_cifrado` + `dni_hmac`; nunca en claro en logs. El descifrado solo existe vía `core.actor_datos_personales_descifrar(uuid, motivo)` con nivel 3 y auditoría.
8. **Clasificación.** Actores, organizaciones, reuniones y PDF en `core.documentos`: nivel **2 (Reservado)**. `core.actor_datos_personales`: nivel **3 (Confidencial)**.
9. **Aprobación.** Todo el HITL lo aprueba el `sectorista`; `es_validado_humano=true` solo se escribe tras la aprobación.

### 0.1 Fuentes verificadas usadas por el esqueleto

| Fuente | Qué se toma |
|---|---|
| `lib/db/repos/resultados.ts:124` | `listarReuniones` para la vista de preselección. |
| `lib/db/repos/resultados.ts:219-224` | Contrato `AsistenteEntrada = { nombre, cargo, actorId, omitido }`. |
| `lib/db/repos/resultados.ts:263-408` | `vincularAsistentes`: validación de rol, UPSERT en `core.reunion_participantes`, savepoints por fila, `asistencia_registrada=true`. |
| `lib/db/repos/actors.ts:1873-2057` | `fusionarActor`: rol `sectorista`/`administrador`, nivel ≥3, reasignación de puentes, membresías, `core.actor_fusion` opcional, baja lógica del origen y auditoría. |
| `scripts/matriz/match_actores.py:65-70` | `UMBRAL_EMB_AUTO=0.87`, `UMBRAL_EMB_DUDOSO=0.78`, `UMBRAL_LEX_AUTO=0.90`, `UMBRAL_LEX_DUDOSO=0.72`, `UMBRAL_SOPORTE_EMB=0.78`. |
| `scripts/matriz/match_actores.py:787-869` | Cascada léxico/embedding y ramas `dudoso`/`sin acierto`. |
| `scripts/matriz/detectar_duplicados.py:50-52` | `UMBRAL_FUZZY=0.92`, `UMBRAL_EMBEDDINGS=0.90`, `UMBRAL_COMPATIBILIDAD=0.88`. |
| `docs/control_plane/08_vlm_primera_capa_llm_segunda.md` | Contratos `ExtractionResult<T>`, `EvidenceBundle`, `ConfidenceNote`, `IConfidenceAssessor`. |
| `docs/control_plane/04_seguridad_observabilidad_deploy.md` | `set_config` por transacción, `pgp_sym_encrypt`/`hmac`, `audit.datos_personales_acceso`, niveles de clasificación. |
| `docs/control_plane/05_api_tiempo_real_angular.md` | Convenciones `/api/v1`, JWT Bearer, `Idempotency-Key`, `ETag`/`If-Match`, columnas de `audit.cambios`. |
| `docs/control_plane/11_decisiones_cerradas_workflow.md` | Decisiones cerradas, modelo de propuesta, campos obligatorios/opcionales y alcance de escritura. |

---

## 1. Solución y proyectos .NET

### 1.1 Solución propuesta

```text
Avisa.Workflow.sln
src/
  Avisa.Workflow.Contracts/      DTOs, enums, records, interfaces de puertos, constantes
  Avisa.Workflow.Data/           Npgsql/Dapper, repositorios, SQL de core.* y ocr.*
  Avisa.Workflow.Ocr/            Render, VLM capa 1, evidencia, LLM capa 2, pipeline OCR
  Avisa.Workflow.Etl/            Contraste, resolvers, propuesta, validación, commit, HITL
  Avisa.Workflow.Api/            ASP.NET Core 10, endpoints, auth, SignalR
  Avisa.Workflow.Worker/         Hosted service de jobs de propuesta y reintentos
tests/
  Avisa.Workflow.Tests/          xUnit: unitarias, integración Testcontainers, contrato WireMock
```

- Target: `net10.0`, C# 14, nullable enable, `TreatWarningsAsErrors` en CI.
- Los proyectos `Avisa.Workflow.Ocr` y `Avisa.Workflow.Etl` son la **fachada de workflow**. Pueden referenciar las bibliotecas ya diseñadas en `02_motor_ocr_dotnet.md` (`Avisa.Ocr.*`) y `03_etl_hitl_gold.md` (`Avisa.Etl.*`) en lugar de duplicar su lógica. Si se implementan desde cero, mantienen los mismos contratos de `08_vlm_primera_capa_llm_segunda.md`.
- `Avisa.Workflow.Contracts` no referencia ningún otro proyecto. `Data` solo referencia `Contracts`. `Ocr` referencia `Contracts`. `Etl` referencia `Contracts` y `Data`. `Api` y `Worker` son la raíz de composición.

### 1.2 Responsabilidades por proyecto

| Proyecto | Responsabilidad | Dependencias principales | No hace |
|---|---|---|---|
| `Avisa.Workflow.Contracts` | Contratos de extracción, `ConfidenceNote`, `Proposal`, `ProposalItem`, decisiones HITL, `AsistenteEntrada`, `FusionRequest`, resultados de resolvers, constantes de umbrales y niveles. | Ninguna. | No conoce Npgsql, HTTP ni ASP.NET. |
| `Avisa.Workflow.Data` | `NpgsqlSessionFactory` con `set_config` por transacción; `ProposalRepository`; repositorios de lectura de `core.actores`, `core.organizaciones`, `core.entidades`, `core.cat_unidades_organicas`, `core.reuniones_dialogo`, `core.actor_alias`, `core.actor_membresia`, `core.actor_datos_personales`; `AuditWriter`; `IdempotencyStore`; SQL de PII. | `Contracts`, `Npgsql`, `Dapper`. | No decide matching ni estados de propuesta. |
| `Avisa.Workflow.Ocr` | Ingesta/render, `IVlmExtractor`, `IConfidenceAssessor`, `EvidenceBundleBuilder`, `PageEvidenceExtractor`, `RowSegmenter`, `OcrPipeline`, caché por hash. | `Contracts`, `OpenAI 2.15.0`, `Microsoft.Extensions.AI 11.1.0`, `OpenCvSharp4`, `TesseractOCR`, `PDFtoImage`/`MuPDF.NET`. | No escribe en `core.*`; no resuelve identidades. |
| `Avisa.Workflow.Etl` | `CoreContrastService`, resolvers, `DuplicateWarner`, `ProposalBuilder`, `ProposalValidator`, `ProposalStateMachine`, `ParticipantLinker`, `PiiWriter`, `ProposalCommitter`, `HitlApprovalService`, `FusionarActorAdapter`, `ProposalReportBuilder`. | `Contracts`, `Data`, `FuzzySharp`/`F23.StringSimilarity`, cliente de embeddings. | No expone HTTP; no abre transacciones fuera de `ProposalCommitter`/servicios HITL. |
| `Avisa.Workflow.Api` | Endpoints `/api/v1/proposals`, `/api/v1/proposals/{id}/...`, auth JWT, autorización por rol, `ETag`/`If-Match`, `Idempotency-Key`, SignalR de progreso. | `Contracts`, `Etl`, `Data`, ASP.NET Core 10. | No ejecuta OCR pesado en la petición; encola job. |
| `Avisa.Workflow.Worker` | Consume jobs de propuesta, ejecuta `OcrPipeline` → contraste → `ProposalBuilder`, persiste `DRAFT` y pasa a `PENDING_REVIEW`; reintentos idempotentes. | `Contracts`, `Ocr`, `Etl`, `Data`. | No aprueba ni hace commit de `core.*`. |
| `Avisa.Workflow.Tests` | Unitarias, integración con PostgreSQL real, contrato HTTP con WireMock, paridad con scripts Python y con `vincularAsistentes`/`fusionarActor`. | Todos + `xUnit`, `Testcontainers.PostgreSql`, `WireMock.Net`, `FluentAssertions`, `Respawn`. | No usa mocks de base para el commit. |

### 1.3 Regla de composición

```text
Api ──► Etl ──► Data ──► Contracts
 │       ▲
 └──► Worker ──► Ocr ──► Contracts
```

- `Api` y `Worker` registran implementaciones concretas en DI.
- `Data` expone `NpgsqlSessionFactory.OpenAuthorizedAsync(DbSessionScope, ct)`: abre conexión, inicia transacción y ejecuta `set_config('app.rol_codigo', ..., true)`, `set_config('app.usuario_id', ..., true)`, `set_config('app.crypto_key', ..., true)` y `set_config('app.p9_origen', ..., true)` en la misma transacción, replicando el contrato de `lib/db/tenant.ts` citado en `04_seguridad_observabilidad_deploy.md`.
- Ninguna consulta de negocio usa una conexión de pool sin ese contexto.

---

## 2. Contratos y clases clave

### 2.1 Enums y records base

```csharp
namespace Avisa.Workflow.Contracts;

public enum ProposalStatus { Draft, PendingReview, Approved, Rejected }

public enum ProposalItemStatus
{
    Proposed, Matched, New, Duplicate, Approved, Rejected
}

public enum ProposalItemDecision
{
    LinkExisting, CreateNew, MergeIntoExisting, KeepSeparate, Reject
}

public enum ProposalItemKind
{
    Meeting, Person, Organization, Institution, Contact, Participant
}

public enum ResolutionStatus { Matched, Ambiguous, NotFound, TypeMismatch, Blocked }

public enum MatchType
{
    ExactDni, Alias, Name, Membership, Lexical, Embedding,
    Ruc, Abreviatura, RazonSocial, NombreOrganizacion,
    EntitySiglas, EntityNombre, EntityCodigoLegado,
    UnidadSiglas, UnidadNombreCompleto, None
}

public sealed record ProposalItemRef(Guid ProposalId, Guid ItemId, long Version);

public sealed record AsistenteEntrada(
    string? Nombre,
    string? Cargo,
    Guid? ActorId,
    bool Omitido);

public sealed record FusionControl(
    bool ReasignarCasos,
    bool ReasignarDemandas,
    bool ReasignarAlertas,
    bool ReasignarDocumentos,
    bool TransferirMembresias,
    bool DesactivarOrigen,
    bool Confirmado);

public sealed record FusionRequest(
    Guid ProposalId,
    Guid ItemId,
    Guid OrigenActorUid,
    Guid DestinoActorUid,
    string Motivo,
    FusionControl Control);
```

`ConfidenceNote`, `EvidenceBundle`, `ExtractionResult<T>`, `PageEvidence`, `RowEvidence`, `OcrEvidence` y `DeterministicEvidence` se toman tal cual de `08_vlm_primera_capa_llm_segunda.md`; no se crea un segundo contrato de confianza.

### 2.2 Interfaces y clases con métodos concretos

#### Ocr (capa 1 y capa 2)

| Clase / interfaz | Métodos concretos | Nota |
|---|---|---|
| `IVlmExtractor` / `VlmExtractor` | `Task<ExtractionResult<HeaderExtraction>> ExtractHeaderAsync(HeaderExtractionInput input, CancellationToken ct)`; `Task<ExtractionResult<AttendanceRowExtraction>> ExtractRowAsync(RowExtractionInput input, CancellationToken ct)` | Único extractor. |
| `IConfidenceAssessor` / `LlmConfidenceAssessor` | `Task<ConfidenceNote> AssessHeaderAsync(EvidenceBundle bundle, CancellationToken ct)`; `Task<IReadOnlyList<ConfidenceNote>> AssessRowsAsync(IReadOnlyList<EvidenceBundle> bundles, CancellationToken ct)` | No re-extrae; evalúa. |
| `EvidenceBundleBuilder` | `EvidenceBundle BuildHeader(HeaderExtractionInput input, ExtractionResult<HeaderExtraction> extraction, PageEvidence page, OcrEvidence ocr, DeterministicEvidence det, SchemaContext schema)`; `EvidenceBundle BuildRow(RowExtractionInput input, ExtractionResult<AttendanceRowExtraction> extraction, PageEvidence page, RowEvidence row, OcrEvidence ocr, DeterministicEvidence det, SchemaContext schema)` | Ensambla todo lo que ve el LLM. |
| `PageEvidenceExtractor` | `Task<PageEvidence> ExtractAsync(PageImage page, CancellationToken ct)`; `Task<RowEvidence> ExtractRowAsync(PageImage page, RowCrop crop, CancellationToken ct)` | OpenCV/Tesseract/reglas. |
| `RowSegmenter` | `IReadOnlyList<RowCrop> Segment(PageImage page, PageEvidence evidence)` | Segmentación de filas. |
| `OcrPipeline` | `Task<ExtractedMeeting> RunAsync(AttendanceUpload upload, CancellationToken ct)` | Orquesta render → VLM → evidencia → LLM → normalización explícita. |

#### Etl (contraste, propuesta, HITL y commit)

| Clase / interfaz | Métodos concretos | Responsabilidad |
|---|---|---|
| `CoreContrastService` | `Task<ContrastResult> ContrastAsync(ExtractedMeeting extraction, ContrastContext context, CancellationToken ct)` | Orquesta resolvers y duplicados; nunca escribe. |
| `MeetingResolver` | `Task<ResolutionResult<MeetingMatch>> ResolveAsync(MeetingCandidate candidate, ContrastContext context, CancellationToken ct)`; `Task<MeetingCompatibility> ValidateExistingAsync(Guid meetingId, MeetingCandidate candidate, CancellationToken ct)` | Modo `existing`/`new`; sugiere candidatos por fecha/lugar/título; no usa `codigo_reunion` como identidad. |
| `PersonResolver` | `Task<ResolutionResult<PersonMatch>> ResolveAsync(PersonCandidate candidate, ContrastContext context, CancellationToken ct)`; `Task<ResolutionResult<PersonMatch>> ResolveByDniHmacAsync(string? dni, ContrastContext context, CancellationToken ct)`; `ResolveByAliasAsync`; `ResolveByNameAsync`; `ResolveByMembershipAsync`; `ResolveByFuzzyAsync` | Cascada DNI `dni_hmac` → alias → nombre → membresía → léxico/embedding; guardia `naturaleza='persona'`. |
| `OrganizationResolver` | `Task<ResolutionResult<OrganizationMatch>> ResolveAsync(OrganizationCandidate candidate, ContrastContext context, CancellationToken ct)`; `ResolveByRucAsync`; `ResolveByAbreviaturaAsync`; `ResolveByRazonSocialAsync`; `ResolveByNombreAsync`; `ResolveByFuzzyAsync` | Join `core.organizaciones.actor_uid = core.actores.actor_uid`; guardia `naturaleza='organizacion'`. |
| `InstitutionResolver` | `Task<ResolutionResult<InstitutionMatch>> ResolveAsync(InstitutionCandidate candidate, ContrastContext context, CancellationToken ct)`; `Task<EntityMatch?> ResolveEntityAsync(string? siglas, string? nombre, string? codigoLegado, CancellationToken ct)`; `Task<UnidadMatch?> ResolveUnidadAsync(int entidadId, string? siglas, string? nombreCompleto, CancellationToken ct)`; `Task<ActorMatch?> ResolveActorForEntityAsync(EntityMatch entity, UnidadMatch? unidad, CancellationToken ct)` | `core.entidades` + `core.cat_unidades_organicas` → actor en `core.actores` (`naturaleza='organizacion'`, `tipo_actor_id=1`). |
| `EntityContactResolver` | `Task<ResolutionResult<ContactMatch>> ResolveAsync(EntityContactCandidate candidate, ContrastContext context, CancellationToken ct)`; `ProposalItemDraft BuildNewPersonProposal(EntityContactCandidate candidate, EntityMatch? entity, UnidadMatch? unidad)`; `ProposalItemDraft BuildMembershipProposal(Guid personItemId, Guid entityActorUid, string? cargo)` | Contactos de entidad: actor persona nuevo + `core.actor_membresia`; si la entidad no existe, propone crearla según tipo detectado. |
| `DuplicateWarner` | `Task<DuplicateWarning?> CheckAsync(ProposalItemDraft item, ContrastContext context, CancellationToken ct)`; `Task<IReadOnlyList<DuplicateWarning>> CheckBatchAsync(IReadOnlyList<ProposalItemDraft> items, ContrastContext context, CancellationToken ct)` | Aplica umbrales de `detectar_duplicados.py`; marca `duplicate_of`; nunca fusiona. |
| `ConfidencePolicy` | `ProposalItemStatus MapStatus(ConfidenceNote note, ResolutionResult<object> resolution, DuplicateWarning? duplicate)`; `IReadOnlyList<string> ApplyHardGates(ProposalItemDraft item, ConfidenceNote note)` | Mapea `ACCEPT`/`REVIEW`/`REJECT` a estado/prioridad; todo sigue siendo propuesta. |
| `ProposalBuilder` | `Task<ProposalDraft> BuildAsync(ExtractedMeeting extraction, IReadOnlyList<ConfidenceNote> notes, ContrastResult contrast, ProposalBuildContext context, CancellationToken ct)`; `ProposalItemDraft BuildMeetingItem(...)`; `ProposalItemDraft BuildPersonItem(...)`; `ProposalItemDraft BuildOrganizationItem(...)`; `ProposalItemDraft BuildInstitutionItem(...)`; `ProposalItemDraft BuildContactItem(...)`; `ProposalItemDraft BuildParticipantItem(...)` | Arma `Proposal` + `ProposalItem[]`; no escribe en `core.*`. |
| `ProposalValidator` | `ValidationResult Validate(ProposalDraft proposal, IReadOnlyList<ProposalItemDraft> items)`; `ValidationResult ValidateMeeting(...)`; `ValidatePerson(...)`; `ValidateOrganization(...)`; `ValidateInstitution(...)`; `ValidateParticipant(...)` | Obligatorios/opcionales por entidad; XOR de `institucion_uid`; guardia de tipo; bloquea commit si falta obligatorio. |
| `ProposalStateMachine` | `void EnsureCanSubmit(ProposalStatus current)`; `void EnsureCanApprove(ProposalStatus current)`; `void EnsureCanReject(ProposalStatus current)`; `void EnsureCanCommit(ProposalStatus current, CommitStatus commitStatus)` | Transiciones válidas y errores de dominio. |
| `ParticipantLinker` | `IReadOnlyList<AsistenteEntrada> BuildPayload(Proposal proposal, IReadOnlyList<ProposalItem> items)`; `Task<VinculacionResultado> LinkAsync(NpgsqlConnection conn, NpgsqlTransaction tx, Guid reunionId, IReadOnlyList<ParticipantLink> links, CancellationToken ct)`; `Task SetInstitucionUidAsync(NpgsqlConnection conn, NpgsqlTransaction tx, Guid reunionId, Guid actorUid, Guid? institucionUid, CancellationToken ct)` | Construye el payload compatible con `vincularAsistentes`; setea `institucion_uid` solo con actor válido o `null`. |
| `PiiWriter` | `Task<PiiWriteResult> WriteAsync(NpgsqlConnection conn, NpgsqlTransaction tx, PiiWriteRequest request, CancellationToken ct)`; `Task<Guid?> FindActorByDniHmacAsync(NpgsqlConnection conn, NpgsqlTransaction tx, string dni, CancellationToken ct)`; `Task AuditAccessAsync(NpgsqlConnection conn, NpgsqlTransaction tx, PiiAuditEntry entry, CancellationToken ct)` | `dni_cifrado` + `dni_hmac` en SQL; email/teléfono cifrados; auditoría; sin logs en claro. |
| `ProposalCommitter` | `Task<CommitResult> CommitAsync(Guid proposalId, CommitContext context, CancellationToken ct)`; `CommitMeetingAsync`; `CommitActorsAsync`; `CommitOrganizationsAsync`; `CommitEntitiesAsync`; `CommitPiiAsync`; `CommitAliasesAsync`; `CommitMembershipsAsync`; `CommitParticipantsAsync`; `CommitDocumentAsync`; `CommitFusionsAsync`; `WriteAuditAsync` | Única escritura a `core.*`; transacción completa; idempotente. |
| `HitlApprovalService` | `Task<Proposal> SubmitForReviewAsync(Guid proposalId, Guid userId, CancellationToken ct)`; `Task<ProposalItem> SaveItemDecisionAsync(ProposalItemRef itemRef, ProposalItemDecision decision, JsonDocument decisionPayload, Guid userId, CancellationToken ct)`; `Task<ApprovalResult> ApproveAsync(Guid proposalId, long expectedVersion, Guid userId, string roleCode, CancellationToken ct)`; `Task<Proposal> RejectAsync(Guid proposalId, long expectedVersion, string reason, Guid userId, CancellationToken ct)` | Valida rol `sectorista`; concurrencia optimista; dispara commit. |
| `FusionarActorAdapter` | `Task<FusionResult> FusionarAsync(NpgsqlConnection conn, NpgsqlTransaction tx, FusionRequest request, ActorScope scope, CancellationToken ct)`; `Task ValidateAsync(FusionRequest request, ActorScope scope, CancellationToken ct)` | Deriva a la semántica de `fusionarActor` con parámetros de control de usuario; misma transacción del commit. |
| `ProposalReportBuilder` | `Task<ProposalReport> BuildAsync(Guid proposalId, CancellationToken ct)`; `ProposalReport Build(IReadOnlyList<ProposalItem> items)` | Conteos por decisión: matched/proposed/new/duplicate/rejected/blocked. |
| `IdempotencyStore` | `Task<IdempotencyResult> TryBeginAsync(string sourceSha256, string meetingMode, Guid? meetingId, CancellationToken ct)`; `Task CompleteAsync(Guid proposalId, string commitIdempotencyKey, CancellationToken ct)` | Evita reprocesos y doble commit. |
| `AuditWriter` | `Task WriteChangeAsync(NpgsqlConnection conn, NpgsqlTransaction tx, AuditChange change, CancellationToken ct)`; `Task WritePiiAccessAsync(NpgsqlConnection conn, NpgsqlTransaction tx, PiiAuditEntry entry, CancellationToken ct)` | `audit.cambios` y `audit.datos_personales_acceso`. |
| `DocumentRegistrar` | `Task<Guid> RegisterAsync(NpgsqlConnection conn, NpgsqlTransaction tx, DocumentRegistration registration, CancellationToken ct)` | Registra el PDF en `core.documentos` con `nivel_clasificacion=2`, usando el contrato existente de documentos. |
| `VincularAsistentesAdapter` | `Task<VinculacionResultado> VincularAsync(NpgsqlConnection conn, NpgsqlTransaction tx, Guid reunionId, IReadOnlyList<AsistenteEntrada> asistentes, CancellationToken ct)` | Réplica transaccional del contrato de `lib/db/repos/resultados.ts:263-408`. |

#### Data

| Clase / interfaz | Métodos concretos |
|---|---|
| `NpgsqlSessionFactory` | `Task<AuthorizedSession> OpenAuthorizedAsync(DbSessionScope scope, CancellationToken ct)`; `Task<AuthorizedSession> OpenReadOnlyAsync(DbSessionScope scope, CancellationToken ct)` |
| `ProposalRepository` | `Task<Proposal> CreateAsync(ProposalDraft draft, Guid createdBy, CancellationToken ct)`; `Task<Proposal?> GetAsync(Guid proposalId, CancellationToken ct)`; `Task<IReadOnlyList<Proposal>> ListPendingAsync(int limit, CancellationToken ct)`; `Task<Proposal> UpdateDraftAsync(Guid proposalId, long expectedVersion, ProposalDraft draft, CancellationToken ct)`; `Task<ProposalItem> SaveItemDecisionAsync(ProposalItemRef itemRef, ProposalItemDecision decision, JsonDocument payload, Guid userId, CancellationToken ct)`; `Task<Proposal> TransitionStatusAsync(Guid proposalId, long expectedVersion, ProposalStatus next, Guid userId, string? reason, CancellationToken ct)`; `Task<Proposal> TryBeginCommitAsync(Guid proposalId, string commitIdempotencyKey, CancellationToken ct)`; `Task MarkCommittedAsync(Guid proposalId, string txid, CancellationToken ct)`; `Task MarkCommitFailedAsync(Guid proposalId, string sanitizedError, CancellationToken ct)` |
| `CoreCatalogRepository` | `Task<IReadOnlyList<ActorRow>> FindPersonCandidatesAsync(...)`; `FindOrganizationCandidatesAsync(...)`; `FindEntityCandidatesAsync(...)`; `FindUnidadCandidatesAsync(...)`; `FindMeetingCandidatesAsync(...)`; `FindAliasCandidatesAsync(...)`; `FindMembershipCandidatesAsync(...)`; `FindDuplicateCandidatesAsync(...)` |
| `ActorRepository` | `Task<Guid> InsertActorAsync(...)`; `Task UpdateActorAsync(...)`; `Task InsertAliasAsync(...)`; `Task InsertMembershipAsync(...)`; `Task<bool> MembershipExistsAsync(...)` |
| `MeetingRepository` | `Task<Guid> InsertMeetingAsync(...)`; `Task<MeetingRow?> GetMeetingAsync(Guid id, CancellationToken ct)`; `Task<IReadOnlyList<MeetingRow>> ListForPreselectionAsync(...)` |
| `EntityRepository` | `Task<int> InsertEntidadAsync(...)`; `Task<int> InsertUnidadAsync(...)`; `Task<EntityRow?> FindEntidadAsync(...)`; `Task<UnidadRow?> FindUnidadAsync(...)` |
| `PiiSql` | Constantes SQL de `hmac`, `pgp_sym_encrypt`, `core.actor_datos_personales_descifrar` y consultas de auditoría. |

#### Api y Worker

| Clase | Métodos / endpoints |
|---|---|
| `ProposalEndpoints` | `POST /api/v1/proposals` (crear desde artefacto/subida), `GET /api/v1/proposals/{id}`, `GET /api/v1/proposals?status=PENDING_REVIEW`, `PATCH /api/v1/proposals/{id}/items/{itemId}`, `POST /api/v1/proposals/{id}/submit`, `POST /api/v1/proposals/{id}/approve`, `POST /api/v1/proposals/{id}/reject`, `POST /api/v1/proposals/{id}/commit`, `GET /api/v1/proposals/{id}/report`. |
| `JwtRoleAuthorization` | `RequireRole("sectorista")` para aprobar/rechazar/commit; `RequireAnyRole("sectorista","analista_cualitativo","direccion_oaipcs","administrador")` para crear/editar borrador. |
| `ProposalHub` | Eventos `proposal.updated`, `proposal.item.decided`, `proposal.commit.started`, `proposal.commit.completed`, `proposal.commit.failed` (sin PII). |
| `ProposalJobWorker` | `ExecuteAsync(CancellationToken ct)`; consume jobs tipo `asistencia_propuesta`; lease/reintento. |
| `ProposalJobHandler` | `Task HandleAsync(ProposalJob job, CancellationToken ct)`: `OcrPipeline.RunAsync` → `CoreContrastService.ContrastAsync` → `ProposalBuilder.BuildAsync` → `ProposalRepository.CreateAsync` → `SubmitForReviewAsync`. |

### 2.3 Contratos de resolución

```csharp
public sealed record MatchCandidate(
    Guid? ActorUid,
    int? EntityId,
    int? UnidadId,
    string DisplayName,
    MatchType MatchType,
    double Score,
    bool TypeSafe,
    IReadOnlyDictionary<string, object?> Evidence);

public sealed record ResolutionResult<T>(
    ResolutionStatus Status,
    T? Value,
    IReadOnlyList<MatchCandidate> Candidates,
    string? Reason);

public sealed record MeetingMatch(Guid ReunionId, string? Titulo, DateOnly? Fecha, string? Lugar);
public sealed record PersonMatch(Guid ActorUid, string NombreActual, string? CargoActual, Guid? OrganizacionAnclaUid);
public sealed record OrganizationMatch(Guid ActorUid, string NombreActual, string? RazonSocial, string? Ruc, string? Abreviatura);
public sealed record InstitutionMatch(int? EntidadId, int? UnidadId, Guid? ActorUid, string? Nombre);
public sealed record ContactMatch(Guid? ExistingActorUid, EntityMatch? Entity, UnidadMatch? Unidad);
```

Regla de uso: `ResolutionStatus.Ambiguous` y `TypeMismatch` siempre producen ítem `PROPOSED`/`DUPLICATE` con candidatos y van a HITL; nunca se eligen automáticamente.

---

## 3. Modelo de datos de propuesta

### 3.1 DDL propuesto (`ocr.proposal` / `ocr.proposal_item`)

> Esquema nuevo, propuesto. No modifica `core.*`.

```sql
create schema if not exists ocr;

create table if not exists ocr.proposal (
  id uuid primary key,
  source_sha256 text not null,
  source_filename text not null,
  source_upload_id uuid null,
  page_count int not null check (page_count between 1 and 5),
  meeting_mode text not null check (meeting_mode in ('existing', 'new')),
  meeting_id uuid null,
  status text not null check (status in ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED')),
  version bigint not null default 1,
  confidence_note jsonb null,
  payload jsonb not null,
  missing_required_fields text[] not null default '{}',
  duplicate_warning_count int not null default 0,
  created_by uuid not null,
  reviewed_by uuid null,
  reviewed_at timestamptz null,
  rejection_reason text null,
  commit_status text not null default 'NOT_COMMITTED'
    check (commit_status in ('NOT_COMMITTED', 'COMMITTED', 'FAILED')),
  commit_idempotency_key text null unique,
  commit_txid text null,
  committed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint proposal_meeting_mode_chk check (
    (meeting_mode = 'existing' and meeting_id is not null) or
    (meeting_mode = 'new' and meeting_id is null)
  )
);

create unique index if not exists ux_proposal_active_source
  on ocr.proposal (source_sha256, meeting_mode, coalesce(meeting_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status <> 'REJECTED';

create table if not exists ocr.proposal_item (
  id uuid primary key,
  proposal_id uuid not null references ocr.proposal(id) on delete cascade,
  kind text not null check (kind in ('meeting', 'person', 'organization', 'institution', 'contact', 'participant')),
  source_row_id text null,
  source_page int null,
  status text not null check (status in ('PROPOSED', 'MATCHED', 'NEW', 'DUPLICATE', 'APPROVED', 'REJECTED')),
  decision text null check (decision in ('LINK_EXISTING', 'CREATE_NEW', 'MERGE_INTO_EXISTING', 'KEEP_SEPARATE', 'REJECT')),
  match_type text null,
  matched_actor_uid uuid null,
  matched_entity_id int null,
  matched_unidad_id int null,
  confidence numeric(5,4) null,
  duplicate_of uuid null,
  duplicate_of_type text null check (duplicate_of_type in ('actor', 'item')),
  payload jsonb not null,
  candidates jsonb not null default '[]',
  confidence_note jsonb null,
  field_states jsonb not null default '{}',
  missing_required_fields text[] not null default '{}',
  decision_payload jsonb null,
  decided_by uuid null,
  decided_at timestamptz null,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ix_proposal_item_proposal on ocr.proposal_item (proposal_id);
create index if not exists ix_proposal_item_status on ocr.proposal_item (status);
```

### 3.2 Estados

**Propuesta (`ocr.proposal.status`):**

```text
DRAFT ──submit──► PENDING_REVIEW ──approve──► APPROVED ──commit──► (commit_status=COMMITTED)
  ▲                    │
  └──────devolver──────┤
                       └──reject──► REJECTED
```

- `DRAFT`: el worker está armando o el sectorista guarda cambios.
- `PENDING_REVIEW`: lista para HITL; se puede editar y decidir ítems.
- `APPROVED`: aprobada por `sectorista`; `commit_status` pasa a `COMMITTED` o `FAILED`.
- `REJECTED`: terminal; no toca `core.*`. Se permite crear una nueva propuesta para el mismo `source_sha256` porque el índice único excluye `REJECTED`.

**Ítem (`ocr.proposal_item.status`):**

| Estado | Significado |
|---|---|
| `PROPOSED` | Hay candidatos dudosos/ambiguos o faltan campos; requiere revisión. |
| `MATCHED` | Match exacto único (DNI `dni_hmac`, alias, nombre, RUC, siglas, etc.); el sectorista confirma o cambia. |
| `NEW` | Sin match; se propone crear entidad/actor/reunión. |
| `DUPLICATE` | `DuplicateWarner` marcó `duplicate_of`; requiere decisión explícita. |
| `APPROVED` | El sectorista aprobó el ítem (decisión registrada). |
| `REJECTED` | El sectorista rechazó el ítem; no se escribe. |

**Decisión humana (`ocr.proposal_item.decision`):**

| Decisión | Efecto en commit |
|---|---|
| `LINK_EXISTING` | Enlaza al `matched_actor_uid`/`matched_entity_id`; no crea actor nuevo. |
| `CREATE_NEW` | Crea actor/organización/entidad/reunión nueva según `kind`. |
| `MERGE_INTO_EXISTING` | Crea el actor origen si aún no existe y llama a `FusionarActorAdapter` con `FusionRequest` (origen, destino, motivo, control). El participante se vincula al actor destino, no al origen desactivado. |
| `KEEP_SEPARATE` | Crea nuevo aunque haya advertencia de duplicado; registra la decisión en auditoría. |
| `REJECT` | Omite el ítem; si es participante, se envía con `omitido=true`. |

### 3.3 Contenido de `payload` y `confidence_note`

`ocr.proposal.payload` (jsonb) guarda el contexto de la subida:

```json
{
  "source": { "sha256": "...", "filename": "...", "pageCount": 3, "uploadId": "..." },
  "meetingMode": "existing",
  "meetingId": "...",
  "header": { "titulo": "...", "fecha": "...", "lugar": "...", "tema": "..." },
  "meetingProposal": { "titulo": "...", "fecha": "...", "lugar": "...", "tipoId": 1, "convocanteUnidadId": 10, "nivelClasificacion": 2 },
  "document": { "nivelClasificacion": 2 },
  "warnings": [],
  "counts": { "rows": 12, "matched": 5, "proposed": 3, "new": 2, "duplicate": 2 }
}
```

`ocr.proposal_item.payload` (jsonb) guarda los datos extraídos, normalizados y la propuesta de escritura:

```json
{
  "extracted": { "nombre": "...", "dni": "...", "cargo": "...", "organizacion": "...", "institucion": "..." },
  "normalized": { "nombre": "...", "dni": "...", "cargo": "..." },
  "proposedCore": {
    "actor": { "nombre_actual": "...", "naturaleza": "persona", "tipo_actor_id": 1, "rol_actor_id": 7, "nivel_clasificacion": 2 },
    "datosPersonales": { "dni": "...", "email": "...", "telefono": "..." },
    "organizacion": null,
    "membresia": null,
    "entidad": null,
    "unidad": null,
    "participante": { "cargo": "...", "institucion_uid": null, "asistio": true }
  },
  "ui": { "form": "institution_actor", "showInstitutionForm": true, "showOrganizationForm": true },
  "warnings": []
}
```

`ocr.proposal_item.confidence_note` guarda el `ConfidenceNote` serializado de `08_vlm_primera_capa_llm_segunda.md`: `Overall`, `OverallScore`, `Fields` (estado/score/razón por campo), `Flags`, `Rationale`, `RecommendedAction`, `EvidenceUsed`, `Model`, `PromptVersion`, `CreatedAt`. `field_states` guarda el mapa campo → `resuelto`/`no_resuelto`/`no_aplica`/`sin_dato` para la UI.

### 3.4 Campos obligatorios/opcionales y destino en `core.*`

| `kind` | Obligatorios | Opcionales | Destino en commit |
|---|---|---|---|
| `meeting` | `titulo`, `fecha`, `lugar`, `tipo_id`, `convocante_unidad_id`, `nivel_clasificacion=2` | `caso_id`, `region_texto`, `responsable_usuario_id`, `codigo_legado`, `programada` (columna existente, opcional) | `core.reuniones_dialogo` (solo si `meeting_mode='new'`; si `existing`, se valida y no se sobrescribe sin aprobación). |
| `person` | `nombre_actual`, `naturaleza='persona'`, `tipo_actor_id`, `rol_actor_id`, `nivel_clasificacion=2` | DNI, email, teléfono, cargo, región, `organizacion_ancla_uid`, organización/membresía | `core.actores` + `core.actor_datos_personales` (nivel 3) + `core.actor_alias` + `core.actor_membresia`. |
| `organization` | `nombre_actual`, `naturaleza='organizacion'`, `tipo_actor_id`, `rol_actor_id`, `razon_social`, `tipo_organizacion_id`, `nivel_clasificacion=2` | RUC, abreviatura, región, dirección, etc. | `core.actores` + `core.organizaciones`. |
| `institution` | `core.entidades.id` o propuesta de entidad nueva (`siglas`, `nombre`, `nivel`, `estado`) | `core.cat_unidades_organicas.id` (`siglas`, `nombre_completo`, `padre_id`, `estado`) | `core.entidades` / `core.cat_unidades_organicas` si es nueva; actor de institución en `core.actores` (`naturaleza='organizacion'`, `tipo_actor_id=1`) para `institucion_uid`. |
| `contact` | `nombre_actual`, `naturaleza='persona'`, `tipo_actor_id`, `rol_actor_id`, `nivel_clasificacion=2`, vínculo a entidad/organización | DNI, email, teléfono, cargo | `core.actores` (persona) + `core.actor_membresia` (`persona_uid`, `organizacion_uid`, `cargo`, `valid_from`, `valid_to`). |
| `participant` | `reunion_id`, `actor_uid`, `asistio` | `cargo`, `institucion_uid` (una organización/institución o `null`) | `core.reunion_participantes` vía `VincularAsistentesAdapter` + `institucion_uid`. En `meeting_mode='new'`, `reunion_id` se resuelve en el commit con el `id` de la reunión creada; en la propuesta se guarda `meetingItemId`. |

Reglas de validación adicionales:

- `naturaleza` solo `'persona'` u `'organizacion'`; guardia de tipo en todos los resolvers.
- `tipo_actor_id` en `1` Actor del Estado, `2` Actor Sociedad Civil, `3` Actor Privado (o catálogo sectorial si el sectorista lo elige); `rol_actor_id` en `1` Principal, `2` Secundario, `3` Tercero, `7` No_determinado.
- `institucion_uid` es **XOR**: organización, institución o `null`; si el payload trae ambos, `ProposalValidator` bloquea y la UI obliga a elegir.
- `nivel_clasificacion` de actores/organizaciones/reuniones/PDF = `2`; `core.actor_datos_personales` = `3`.
- `core.actor_alias.tipo` y `fuente` se toman del ítem aprobado; `fuente='WORKFLOW'`; no se inventan valores de catálogo.
- `core.actores.email_contacto`/`telefono_contacto` solo se pueblan si el sectorista los marca como contacto público; los datos sensibles van cifrados a `core.actor_datos_personales`.
- La UI muestra **separados y ambos visibles** los formularios «Actor de institución» y «Actor de organización». Si la fila trae institución, se usa el formulario de institución; si trae organización, el de organización; si no trae ninguno, ambos quedan visibles vacíos.

---

## 4. Flujo de procesamiento y contraste

### 4.1 Secuencia de etapas

1. **Upload/ingest:** `POST /api/v1/proposals` recibe PDF (≤5 páginas) + `meeting_mode` + `meeting_id` opcional. Calcula `source_sha256`, valida MIME/tamaño/páginas, crea job y devuelve `202`.
2. **Render:** `OcrPipeline` renderiza páginas con MuPDF.NET/PDFtoImage a `PageImage` (OpenCV Mat).
3. **Capa 1 VLM:** `VlmExtractor.ExtractHeaderAsync` y `ExtractRowAsync` extraen cabecera y filas; guardan logprobs, modelo, promptVersion.
4. **Evidencia:** en paralelo, `PageEvidenceExtractor` ejecuta OpenCV/Tesseract/reglas; no sustituye valores del VLM.
5. **Capa 2 LLM:** `LlmConfidenceAssessor` recibe `EvidenceBundle` completo y devuelve `ConfidenceNote` por cabecera y por fila/página; no re-extrae.
6. **Normalización explícita:** padding DNI, dígito RENIEC, dominio de correo, cruce DNI↔celular, sanitización; cada corrección queda auditada y no cambia el valor fuente del VLM sin registro.
7. **Contraste `core`:** `CoreContrastService` ejecuta `MeetingResolver`, `PersonResolver`, `OrganizationResolver`, `InstitutionResolver`, `EntityContactResolver` y `DuplicateWarner`; devuelve `ContrastResult` con candidatos, estados y advertencias. Cero escrituras.
8. **Propuesta:** `ProposalBuilder` arma `ProposalDraft` + `ProposalItemDraft[]`; `ProposalValidator` calcula faltantes; `ProposalRepository` persiste `ocr.proposal` y `ocr.proposal_item` en `DRAFT`; el worker llama `SubmitForReviewAsync` y pasa a `PENDING_REVIEW`.
9. **HITL:** la UI muestra textboxes, candidatos, datos de actores/instituciones, campos faltantes, advertencias de duplicado y `ConfidenceNote`. El sectorista decide ítem por ítem y aprueba/rechaza.
10. **Commit:** `HitlApprovalService.ApproveAsync` valida rol y estado; `ProposalCommitter.CommitAsync` ejecuta la transacción a `core.*`; `ProposalReportBuilder` genera el reporte.

### 4.2 Cascada de matching

#### Reunión (`MeetingResolver`)

- Modo `existing`: `meeting_id` viene de la UI; se valida compatibilidad de cabecera (`fecha`, `lugar`, `titulo` normalizado con `core.normalizar_ref`). Si no coincide, se advierte y el sectorista decide; no se sobrescribe la reunión sin aprobación.
- Modo `new`: se proponen candidatos existentes por `fecha` + `lugar` + `titulo` normalizado (y `caso_id`/`convocante_unidad_id` si se conocen) solo como sugerencia; **no** se asume identidad por `codigo_reunion`.
- Si hay varios candidatos o coincidencia parcial → `Ambiguous` → HITL. Si no hay match → `NEW` → propuesta de `core.reuniones_dialogo`.

#### Persona (`PersonResolver`)

Orden estricto; gana la primera rama que cumple:

1. **DNI exacto vía `dni_hmac`** (prioridad absoluta): `hmac(dni, current_setting('app.crypto_key'), 'sha256')` contra `core.actor_datos_personales.dni_hmac`; join con `core.actores` y guardia `naturaleza='persona'`. Sin descifrar.
2. **Alias exacto** en `core.actor_alias.alias` normalizado con `core.normalizar_ref`; filtrar por `tipo`, `fuente`, `confianza`; guardia de tipo.
3. **Nombre exacto normalizado** en `core.actores.nombre_actual` con `core.normalizar_ref`; si hay >1 → homónimo → HITL.
4. **Membresía/contexto** en `core.actor_membresia` (`persona_uid`, `organizacion_uid`, `cargo`, `valid_from`, `valid_to`) + `core.actores.cargo_actual` para desempatar homónimos.
5. **Léxico ≥ 0.90** con respaldo de embedding ≥ 0.78 (`UMBRAL_LEX_AUTO`, `UMBRAL_SOPORTE_EMB`); si no hay respaldo → `dudoso`.
6. **Embedding ≥ 0.87** (`UMBRAL_EMB_AUTO`).
7. **Embedding ≥ 0.78 o léxico ≥ 0.72** (`UMBRAL_EMB_DUDOSO`, `UMBRAL_LEX_DUDOSO`) → candidato dudoso → HITL.
8. **Nada** → `NEW` → propuesta de actor persona.

#### Organización (`OrganizationResolver`)

Join `core.organizaciones.actor_uid = core.actores.actor_uid`; guardia `naturaleza='organizacion'` y `tipo_actor_id` en 1/2/3 (o sectorial). Orden:

1. `core.organizaciones.ruc` exacto.
2. `core.organizaciones.abreviatura` / `core.actores.abreviatura` normalizada.
3. `core.organizaciones.razon_social` normalizada.
4. `core.actores.nombre_actual` normalizado.
5. Fuzzy/embedding con los mismos umbrales de persona.
6. No-match → `NEW` → propuesta de `core.actores` (`naturaleza='organizacion'`) + `core.organizaciones`.

#### Institución (`InstitutionResolver`)

1. Resolver entidad por `core.entidades.siglas`, `nombre` normalizado o `codigo_legado`, filtrando `estado` activo.
2. Resolver unidad por `core.cat_unidades_organicas.siglas` o `nombre_completo` normalizado dentro de `entidad_id`, respetando `padre_id` y `estado`.
3. Resolver actor de institución en `core.actores` (`naturaleza='organizacion'`, `tipo_actor_id=1` Actor del Estado) para `institucion_uid`; si no existe, proponer su creación.
4. Si no hay match de entidad/unidad → `NEW` → propuesta de `core.entidades`/`core.cat_unidades_organicas` + actor; nunca inventar `actor_uid`.
5. Conflicto entidad/unidad → `Ambiguous` → HITL.

#### Contactos de entidades (`EntityContactResolver`)

- Los contactos de una entidad no están en `core.actores`; se proponen como actores nuevos (`naturaleza='persona'`, `tipo_actor_id=1` si la entidad es pública) y se vinculan **siempre** vía `core.actor_membresia` (`persona_uid` = contacto, `organizacion_uid` = actor de la entidad, `cargo`, `valid_from`, `valid_to`).
- Si la entidad no existe, se propone crearla según el tipo detectado:
  - institución → `core.entidades` / `core.cat_unidades_organicas` + actor de institución;
  - organización → `core.actores` (`naturaleza='organizacion'`) + `core.organizaciones`.
- Luego se vincula el contacto por membresía. La UI muestra el formulario correspondiente según el tipo detectado.

#### Duplicados (`DuplicateWarner`)

- Aplica `detectar_duplicados.py`: nombre exacto, siglas, fuzzy ≥ 0.92 (`UMBRAL_FUZZY`), embeddings ≥ 0.90 (`UMBRAL_EMBEDDINGS`), compatibilidad de grupo ≥ 0.88 (`UMBRAL_COMPATIBILIDAD`).
- Marca `duplicate_of` + `duplicate_of_type` (`actor` o `item`) y estado `DUPLICATE`; agrega advertencia a la UI.
- **No fusiona automáticamente.** La UI ofrece: enlazar existente, crear nuevo, fusionar en existente, mantener separado, rechazar.
- `MERGE_INTO_EXISTING` se registra en `decision_payload` con `FusionRequest` (origen, destino, motivo, `FusionControl`) y se ejecuta en el commit vía `FusionarActorAdapter`.

### 4.3 Política de confianza

`ConfidencePolicy` no decide escritura automática; decide **estado y prioridad de revisión**:

| `ConfidenceNote.RecommendedAction` / flags | Estado del ítem | Efecto |
|---|---|---|
| `ACCEPT` + match exacto único + sin duplicado | `MATCHED` | Candidato confirmable por el sectorista; sigue siendo propuesta. |
| `REVIEW` o flag `warning` | `PROPOSED` | Requiere revisión; candidatos visibles. |
| `REJECT` o flag `critical` / campo crítico ilegible | `PROPOSED` con `blocked=true` | No se puede aprobar sin corregir; se muestra en HITL. |
| Duplicado detectado | `DUPLICATE` | Requiere decisión explícita. |
| Sin match | `NEW` | Propuesta de creación. |

---

## 5. Commit transaccional, idempotencia, auditoría y PII

### 5.1 Precondiciones del commit

`ProposalCommitter.CommitAsync` solo actúa si:

1. `ocr.proposal.status = 'APPROVED'`.
2. `ocr.proposal.commit_status` es `NOT_COMMITTED` o `FAILED` (reintento).
3. El usuario tiene rol `sectorista` (validado en API y en `HitlApprovalService`; el commit usa el mismo `ActorScope`).
4. `ProposalValidator` no reporta faltantes obligatorios ni errores de tipo/XOR.
5. Todos los ítems `DUPLICATE`/`PROPOSED` tienen decisión explícita; los `REJECTED` se omiten.
6. `expectedVersion` coincide (concurrencia optimista).

### 5.2 Transacción de commit (orden)

```text
BEGIN
  set_config('app.rol_codigo', @rol, true)
  set_config('app.usuario_id', @usuario, true)
  set_config('app.crypto_key', @cryptoKey, true)
  set_config('app.p9_origen', @origen, true)

  1. SELECT ... FROM ocr.proposal WHERE id=@id FOR UPDATE
     - verificar status=APPROVED, version=@expectedVersion
     - si commit_status=COMMITTED → devolver resultado existente (idempotente)
     - si commit_idempotency_key ya existe → devolver resultado existente

  2. Reunión
     - meeting_mode='new': INSERT core.reuniones_dialogo
       (titulo, fecha, lugar, tipo_id, convocante_unidad_id, caso_id, region_texto,
        responsable_usuario_id, codigo_legado, origen_dato='WORKFLOW', confidence,
        es_validado_humano=true, nivel_clasificacion=2)
     - meeting_mode='existing': validar existencia; no sobrescribir sin aprobación;
       si el sectorista aprobó cambios explícitos, actualizar solo campos aprobados
       con es_validado_humano=true

  3. Actores (personas, organizaciones, actores de institución)
     - advisory lock por clave de deduplicación (dni_hmac / nombre normalizado / RUC / siglas)
     - INSERT/UPDATE core.actores con origen_dato='WORKFLOW', confidence,
       es_validado_humano=true, nivel_clasificacion=2, activo=true (nuevo)
     - abreviatura/codigo_legado/region_id/cargo_actual segun propuesta aprobada
     - en LINK_EXISTING no se actualiza el actor existente; solo se enlaza
     - guardia naturaleza persona/organizacion

  4. Organizaciones
     - INSERT core.organizaciones (actor_uid, ruc, razon_social, representante_uid,
       tipo_organizacion_id, abreviatura, region_id)

  5. Entidades/unidades nuevas (si se aprobó institución nueva)
     - INSERT core.entidades (siglas, nombre, codigo_legado, nivel, estado)
     - INSERT core.cat_unidades_organicas (entidad_id, siglas, nombre_completo, padre_id, estado)
     - actor de institución en core.actores (naturaleza='organizacion', tipo_actor_id=1)

  6. PII (solo si hay DNI/email/teléfono aprobados)
     - INSERT/UPDATE core.actor_datos_personales
       (actor_uid, dni_cifrado, dni_hmac, email_cifrado, telefono_cifrado, nivel_clasificacion=3)
       usando pgp_sym_encrypt(..., current_setting('app.crypto_key'), 'cipher-algo=aes256')
       y hmac(..., current_setting('app.crypto_key'), 'sha256')
     - INSERT audit.datos_personales_acceso (operacion='insert'/'update', motivo, actor_uid, ...)

  7. Alias
     - INSERT core.actor_alias (actor_uid, alias, tipo, fuente, confianza, es_validado_humano=true)

  8. Membresías
     - INSERT core.actor_membresia (persona_uid, organizacion_uid, cargo, valid_from, valid_to)
       si no existe membresía equivalente

  9. Documento PDF
     - registrar en core.documentos con nivel_clasificacion=2 usando el contrato existente

 10. Participantes
     - construir AsistenteEntrada[] {nombre, cargo, actorId, omitido}
     - deduplicar por actor_uid y fusionar cargo si dos filas resuelven al mismo actor
     - VincularAsistentesAdapter.VincularAsync (misma transacción):
       INSERT ... ON CONFLICT (reunion_id, actor_uid) DO UPDATE SET asistio=true, cargo=coalesce(...)
       y marcar core.reuniones_dialogo.asistencia_registrada=true si hubo vinculados
     - ParticipantLinker.SetInstitucionUidAsync:
       UPDATE core.reunion_participantes SET institucion_uid=@institucionUid
       WHERE reunion_id=@reunionId AND actor_uid=@actorUid
       (solo si @institucionUid es actor válido; si no, null)

 11. Fusiones aprobadas
     - FusionarActorAdapter.FusionarAsync(origen, destino, motivo, FusionControl)
       dentro de la misma transacción

 12. Cierre
     - UPDATE ocr.proposal SET commit_status='COMMITTED', commit_txid=txid,
       committed_at=now(), updated_at=now()
     - INSERT audit.cambios por cada tabla core.* escrita (datos_antes/datos_despues redactados)
COMMIT
```

Si cualquier paso falla: `ROLLBACK` completo. En una transacción corta separada se marca `ocr.proposal.commit_status='FAILED'` con un error sanitizado (sin PII) y se permite reintentar el commit con la misma `commit_idempotency_key`.

### 5.3 Idempotencia

| Nivel | Mecanismo |
|---|---|
| Archivo/subida | `source_sha256` + índice único `ux_proposal_active_source` (excluye `REJECTED`); reprocesar devuelve la propuesta activa. |
| Propuesta | `ocr.proposal.version` para concurrencia optimista; `commit_idempotency_key` único para commit. |
| Reunión | `meeting_id` en modo `existing`; en modo `new`, la propuesta crea una sola reunión por `proposal_id`. |
| Participantes | PK `(reunion_id, actor_uid)` y UPSERT de `vincularAsistentes`; `asistio=true`; `cargo=coalesce(excluded.cargo, cargo)`. |
| Actores/organizaciones | Advisory lock por clave normalizada (`dni_hmac`, nombre normalizado, RUC, siglas) + búsqueda previa en la misma transacción; no se crea si ya existe match exacto. |
| Fusión | `FusionarActorAdapter` valida `origen != destino`; `fusionarActor` deja el origen `activo=false`; reintento detecta origen ya inactivo y devuelve resultado idempotente. |
| Caché OCR/LLM | Clave por hash de evidencia + versión de prompt/modelo (según `08`). |

### 5.4 Auditoría

- **`audit.cambios`** (columnas verificadas en `05_api_tiempo_real_angular.md`): `tabla`, `registro_id`, `accion`, `usuario_id`, `rol_codigo`, `datos_antes`, `datos_despues`, `created_at`. Se escribe en la misma transacción por cada `INSERT`/`UPDATE` en `core.*`; `datos_antes`/`datos_despues` se redactan sin PII en claro.
- **`audit.datos_personales_acceso`** (append-only, `04_seguridad_observabilidad_deploy.md`): `ocurrido_en`, `usuario`, `operacion`, `actor_uid`, `motivo`, `filas_afectadas`, `contexto`. Operaciones usadas: `insert`, `update` al escribir PII; `select_descifrado` solo si el sectorista solicita ver el DNI completo vía `core.actor_datos_personales_descifrar(uuid, motivo)` con nivel 3; `export` si se exporta.
- **`core.actor_fusion`**: si existe, `FusionarActorAdapter` inserta el registro; si no existe, la fusión continúa y el detalle queda en `audit.cambios` (mismo comportamiento que `lib/db/repos/actors.ts:2001-2026`).
- **Reporte de propuesta:** `ProposalReportBuilder` genera conteos por decisión y estado; no incluye PII en claro.

### 5.5 PII y clasificación

- `PiiWriter` nunca calcula cifrado en C#: usa SQL `pgp_sym_encrypt(..., current_setting('app.crypto_key'), 'cipher-algo=aes256')` y `hmac(..., current_setting('app.crypto_key'), 'sha256')`, compatible con `core.actor_datos_personales_descifrar` y `lib/db/repos/pii.ts`.
- Búsqueda por DNI: `SELECT actor_uid FROM core.actor_datos_personales WHERE dni_hmac = hmac(@dni, current_setting('app.crypto_key'), 'sha256')` + join `core.actores` con `naturaleza='persona'`. Nunca se descifra para comparar.
- Logs/trazas: `PiiRedactor` en Serilog/OpenTelemetry; prohibido loguear `dni`, `email`, `telefono`, `dni_cifrado`, `dni_hmac` o payloads completos de filas. Los errores de commit se sanitizan antes de persistir en `ocr.proposal`.
- UI: DNI enmascarado por defecto; el valor completo solo se obtiene con `core.actor_datos_personales_descifrar` y motivo, con auditoría.
- Staging de propuesta: `ocr.proposal_item.payload` puede contener DNI/email/teléfono para que el sectorista complete y verifique; se trata como PII (RLS, acceso restringido, sin logs ni SignalR) y se purga/anonimiza según la política de retención.
- Niveles: `core.actores`, `core.organizaciones`, `core.reuniones_dialogo`, PDF en `core.documentos` → `nivel_clasificacion=2`; `core.actor_datos_personales` → `nivel_clasificacion=3`.

---

## 6. Integración con los flujos existentes

### 6.1 `vincularAsistentes`

Contrato verificado en `lib/db/repos/resultados.ts:219-408`:

- Entrada: `AsistenteEntrada { nombre, cargo, actorId, omitido }`.
- Validaciones: rol con `puedeEditar(scope.rolCodigo)`, `reunionId` UUID, lista no vacía, máximo de asistentes, reunión existente.
- Por fila: si `omitido` o sin `actorId` → `omitido`; si `actorId` inválido → `error`; si es válido → savepoint + `INSERT INTO core.reunion_participantes (reunion_id, actor_uid, cargo, asistio) VALUES (..., true) ON CONFLICT (reunion_id, actor_uid) DO UPDATE SET asistio=true, cargo=coalesce(excluded.cargo, cargo)`.
- Al final: si hubo vinculados, `UPDATE core.reuniones_dialogo SET asistencia_registrada=true WHERE id=@reunionId` (con savepoint tolerante si la columna no existe).
- **No setea `institucion_uid`.**

`VincularAsistentesAdapter` replica ese SQL dentro de la transacción de `ProposalCommitter` (no llama por HTTP, para no romper la atomicidad). `ParticipantLinker` construye el payload:

| Campo | Origen |
|---|---|
| `nombre` | Nombre extraído por VLM (normalizado para presentación). |
| `cargo` | Cargo extraído; si vacío, `core.actor_membresia.cargo` o `core.actores.cargo_actual`. |
| `actorId` | `actor_uid` resuelto o creado en el commit. |
| `omitido` | `true` para filas rechazadas/ilegibles/no resueltas; `false` para asistentes válidos. |

Después del UPSERT, `ParticipantLinker.SetInstitucionUidAsync` ejecuta:

```sql
UPDATE core.reunion_participantes
   SET institucion_uid = @institucionUid
 WHERE reunion_id = @reunionId
   AND actor_uid = @actorUid
```

Solo si `@institucionUid` es un `actor_uid` válido de `core.actores` (organización o institución); si no, `NULL` y flag HITL. La PK `(reunion_id, actor_uid)` garantiza idempotencia.

### 6.2 `fusionarActor`

Contrato verificado en `lib/db/repos/actors.ts:1873-2057`:

- Firma legacy: `fusionarActor(client, scope, origenRef, destinoRef, motivo)`.
- Autorización: `crear`, `editar`, `eliminar`; `maxClasificacion >= 3` (nivel PII); rol `sectorista` o `administrador`.
- Reasigna puentes: `core.casos_actores`, `core.demandas_actores`, `core.alertas_actores`, `core.documento_actores`.
- Membresías: solo si `origen.naturaleza === destino.naturaleza`; transfiere `core.actor_membresia` y evita duplicados.
- Registro: `core.actor_fusion` si existe; si no, `audit.cambios`.
- Baja lógica: `UPDATE core.actores SET activo=false, updated_by=@usuario WHERE actor_uid=@origen`.
- Auditoría: `audit.cambios` con `tabla='core.actores'`, `accion='UPDATE'`, `datos_antes`, `datos_despues` (incluye `fusionado_con`, `motivo`, `reasignados`, `registro_fusion`).

`FusionarActorAdapter` expone `FusionRequest` con parámetros de control de usuario:

```csharp
public sealed record FusionRequest(
    Guid ProposalId,
    Guid ItemId,
    Guid OrigenActorUid,
    Guid DestinoActorUid,
    string Motivo,
    FusionControl Control);
```

- `Control` captura las opciones de la UI: reasignar casos/demandas/alertas/documentos, transferir membresías, desactivar origen y confirmación explícita.
- Comportamiento por defecto: todos los flags `true`, equivalente exacto a `fusionarActor`.
- `DesactivarOrigen=false` se rechaza con `422` en la fusión estándar para no dejar dos actores activos.
- Si el sectorista desmarca algún flag de reasignación, el adaptador ejecuta la variante condicional de los mismos pasos SQL y registra `fusion_control` en `audit.cambios`; las pruebas de paridad cubren el caso todo-`true` contra `fusionarActor`.
- Requiere `sectorista`/`administrador` y nivel ≥3; si no, `403` antes de escribir.
- Se ejecuta en la misma transacción del commit; si falla, rollback completo.

### 6.3 Preselección de reunión

- La vista de reuniones usa `listarReuniones` (`lib/db/repos/resultados.ts:124`) para mostrar reuniones y preseleccionar `meeting_id`.
- El modo `existing` viaja en la subida; `MeetingResolver.ValidateExistingAsync` compara cabecera extraída (`fecha`, `lugar`, `titulo` normalizado) con la reunión preseleccionada y devuelve advertencias. No se usa `codigo_reunion` como clave.
- Sin preselección (`meeting_mode='new'`), se propone una reunión nueva; los candidatos existentes son solo sugerencias.

---

## 7. API y Worker

### 7.1 Endpoints propuestos (bajo `/api/v1/proposals`)

| Método | Ruta | Rol | Uso |
|---|---|---|---|
| `POST` | `/api/v1/proposals` | `sectorista`, `analista_cualitativo`, `direccion_oaipcs`, `administrador` | Crea propuesta desde artefacto/subida; `Idempotency-Key`; devuelve `202` + `proposalId`/`jobId`. |
| `GET` | `/api/v1/proposals/{id}` | lectura autenticada | Devuelve propuesta + ítems + `ConfidenceNote` + faltantes + advertencias; `ETag`. |
| `GET` | `/api/v1/proposals?status=PENDING_REVIEW` | lectura autenticada | Cola HITL paginada. |
| `PATCH` | `/api/v1/proposals/{id}/items/{itemId}` | `sectorista` (y roles de edición según política) | Guarda decisión/edición de ítem con `If-Match`/`version`; `409` si cambió. |
| `POST` | `/api/v1/proposals/{id}/submit` | `sectorista` | `DRAFT` → `PENDING_REVIEW`. |
| `POST` | `/api/v1/proposals/{id}/approve` | `sectorista` | Valida y pasa a `APPROVED`; dispara commit. |
| `POST` | `/api/v1/proposals/{id}/reject` | `sectorista` | `REJECTED` con motivo; no toca `core.*`. |
| `POST` | `/api/v1/proposals/{id}/commit` | `sectorista` | Reintento idempotente de commit si `commit_status='FAILED'`. |
| `GET` | `/api/v1/proposals/{id}/report` | lectura autenticada | Conteos por decisión/estado. |

Convenciones: Bearer JWT, `Idempotency-Key` en creación/commit, `ETag`/`If-Match` en edición, errores `400/401/403/404/409/422`, sin PII en respuestas de error ni en SignalR.

### 7.2 Worker

- Job tipo `asistencia_propuesta` (propuesto) con `artifactId`/`uploadId`, `meetingMode`, `meetingId`, `sourceSha256`.
- `ProposalJobHandler` ejecuta `OcrPipeline.RunAsync` → `CoreContrastService.ContrastAsync` → `ProposalBuilder.BuildAsync` → `ProposalRepository.CreateAsync` → `SubmitForReviewAsync`.
- Reintentos: idempotencia por `source_sha256`; si ya existe propuesta activa, no crea otra.
- Progreso: eventos `proposal.updated`/`proposal.commit.*` en SignalR; sin PII.

---

## 8. Estrategia de pruebas

### 8.1 Unitarias (xUnit)

- **Resolvers:** ramas de la cascada con fakes de repositorio; límites exactos de umbrales (`0.89/0.90`, `0.77/0.78`, `0.86/0.87`, `0.71/0.72`, `0.91/0.92`, `0.89/0.90`); guardia persona/organización; homónimos; alias; membresía; `codigo_reunion` ignorado como identidad.
- **DuplicateWarner:** fuzzy/embedding/compatibilidad; `duplicate_of`; no fusiona; opciones de decisión.
- **ProposalValidator:** obligatorios/opcionales por `kind`; XOR de `institucion_uid`; `nivel_clasificacion` 2/3; bloqueo de commit por faltantes.
- **ProposalStateMachine:** transiciones válidas/inválidas; `DRAFT`/`PENDING_REVIEW`/`APPROVED`/`REJECTED`; reintento de commit.
- **ConfidencePolicy:** `ACCEPT`/`REVIEW`/`REJECT`; flags críticos; nunca auto-escritura.
- **PiiRedactor:** DNI/email/teléfono nunca aparecen en logs, excepciones ni reportes.

### 8.2 Integración (Testcontainers.PostgreSql)

- Levantar PostgreSQL con migraciones reales; ejecutar `core.normalizar_ref`, `hmac`, `pgp_sym_encrypt`, `core.actor_datos_personales_descifrar`, RLS y `set_config`.
- **Commit transaccional:** crear propuesta aprobada con reunión nueva, persona nueva con DNI, organización nueva, contacto de entidad, membresía, participante con `institucion_uid`; verificar filas en `core.reuniones_dialogo`, `core.actores`, `core.organizaciones`, `core.actor_datos_personales`, `core.actor_alias`, `core.actor_membresia`, `core.reunion_participantes`, `core.entidades`/`core.cat_unidades_organicas` y `core.documentos` (nivel 2).
- **Rollback:** forzar fallo en el último paso (p. ej. FK inválida) y verificar que no quedó ninguna fila en `core.*`; `commit_status='FAILED'`.
- **Idempotencia:** repetir commit con misma `commit_idempotency_key`; repetir subida con mismo `source_sha256`; verificar una sola propuesta activa y un solo participante por PK.
- **Concurrencia:** dos aprobaciones simultáneas con `expectedVersion`; una gana, la otra `409`; dos commits simultáneos, uno commitea y el otro devuelve resultado existente.
- **Paridad `vincularAsistentes`:** ejecutar el SQL legacy y el adaptador .NET sobre los mismos datos y comparar `core.reunion_participantes`, `asistencia_registrada` y resumen.
- **Paridad `fusionarActor`:** ejecutar legacy y `FusionarActorAdapter` con `FusionControl` todo-`true`; comparar puentes reasignados, membresías, `activo=false`, `audit.cambios` y `core.actor_fusion` si existe.
- **PII:** verificar `dni_cifrado` no legible, `dni_hmac` coincide con `hmac`, `nivel_clasificacion=3`, fila en `audit.datos_personales_acceso`; intento de descifrado con nivel 2 falla; nivel 3 con motivo audita.
- **RLS/roles:** `sectorista` aprueba; `analista_cualitativo` no aprueba (`403`); conexión sin `set_config` no accede.

### 8.3 Contrato HTTP (WireMock.Net)

- Mock de VLM y LLM: respuestas válidas, JSON inválido, timeout, 429/5xx, logprobs; verificar que el prompt de capa 2 prohíbe re-extraer y que el payload incluye `EvidenceBundle` completo.
- Verificar reintentos/backoff y que no se registra PII en logs de WireMock.
- Pruebas de API con `WebApplicationFactory` + Testcontainers: auth, `Idempotency-Key`, `ETag`/`If-Match`, `409`, `403`, `202`, SignalR sin PII.

### 8.4 Fixtures

| Fixture | Cubre |
|---|---|
| `homonyms.pdf` | Dos actores con mismo nombre normalizado; sin DNI/alias; debe ir a HITL. |
| `dni_exact.pdf` | DNI que coincide con `dni_hmac`; prioridad absoluta; no descifra. |
| `alias_match.pdf` | Alias en `core.actor_alias`; match por alias. |
| `no_match.pdf` | Persona/organización/institución inexistentes; propuesta `NEW`. |
| `duplicates.pdf` | Actor/organización duplicada por fuzzy ≥0.92 / embedding ≥0.90; `DUPLICATE` + opciones. |
| `entity_contacts.pdf` | Contactos de entidad que no están en `core.actores`; propuesta persona + membresía. |
| `new_entity_institution.pdf` | Entidad nueva tipo institución; propuesta `core.entidades`/`core.cat_unidades_organicas` + actor. |
| `new_entity_org.pdf` | Entidad nueva tipo organización; propuesta actor + `core.organizaciones`. |
| `both_org_inst.pdf` | Fila con organización e institución; validador bloquea XOR. |
| `existing_meeting.pdf` | Modo `existing` con cabecera compatible/incompatible; advertencia. |
| `new_meeting.pdf` | Modo `new`; propuesta de `core.reuniones_dialogo`. |
| `illegible_rows.pdf` | Filas ilegibles/rechazadas; `omitido=true`; no se envían como asistentes. |
| `pii.pdf` | DNI/email/teléfono; verificar cifrado, HMAC, auditoría y redacción de logs. |
| `golden_match_actores.json` | Salida de `scripts/matriz/match_actores.py` para paridad de umbrales/ramas. |
| `golden_duplicados.json` | Salida de `scripts/matriz/detectar_duplicados.py` para paridad de duplicados. |

### 8.5 Matriz mínima de pruebas

| Área | Unitarias | Integración | Contrato |
|---|---|---|---|
| Cascada persona | Sí | Sí (SQL `dni_hmac`, alias, nombre) | — |
| Cascada organización | Sí | Sí (RUC, siglas, razón social) | — |
| Institución/entidad | Sí | Sí (`core.entidades`/`cat_unidades_organicas`) | — |
| Contactos de entidad | Sí | Sí (membresía) | — |
| Duplicados | Sí | Sí (fuzzy/embedding) | — |
| Propuesta/estados | Sí | Sí (`ocr.proposal`/`item`) | — |
| Commit/rollback/idempotencia | Sí | Sí | — |
| `vincularAsistentes` | — | Sí (paridad SQL) | — |
| `fusionarActor` | Sí | Sí (paridad SQL) | — |
| VLM/LLM | Sí (prompts/validación) | — | Sí (WireMock) |
| PII/auditoría | Sí (redacción) | Sí (cifrado/auditoría/RLS) | — |
| API/auth/ETag | — | Sí | Sí |

---

## 9. Criterios de aceptación del esqueleto

1. Un PDF ≤5 páginas produce **una** propuesta en `ocr.proposal`; ninguna fila de `core.*` cambia antes de `APPROVED` + commit.
2. Toda fila tiene `ConfidenceNote` y candidatos; los no-match y duplicados quedan como `NEW`/`DUPLICATE`/`PROPOSED` y van a HITL.
3. DNI `dni_hmac` exacto es la primera rama de persona; homónimos y duplicados van a HITL; la guardia de tipo impide persona↔organización.
4. `institucion_uid` es un actor válido o `null`; nunca organización e institución a la vez; la UI muestra ambos formularios separados.
5. `ProposalValidator` bloquea el commit si falta un obligatorio; `ProposalCommitter` es transaccional, idempotente por `source_sha256` + `proposal_id`/`commit_idempotency_key`, y audita PII.
6. `es_validado_humano=true` y `origen_dato='WORKFLOW'` solo se escriben tras aprobación del `sectorista`; niveles 2/3 según tabla.
7. `VincularAsistentesAdapter` replica el contrato de `vincularAsistentes` y `FusionarActorAdapter` el de `fusionarActor` (con parámetros de control de usuario), verificados por pruebas de paridad.
8. No hay DNI/email/teléfono en claro en logs, errores, SignalR ni reportes; el descifrado usa `core.actor_datos_personales_descifrar` con nivel 3 y auditoría.

---

## 10. Diagramas PlantUML

- `plantuml/01_secuencia_propuesta.puml` — subida → VLM → LLM → contraste → propuesta → HITL → commit.
- `plantuml/02_estado_propuesta.puml` — estados de propuesta e ítem y decisiones.
- `plantuml/03_actividad_matching.puml` — cascada persona/organización/institución/contacto.
- `plantuml/04_clases_dominio.puml` — `Proposal`, `ProposalItem`, `ConfidenceNote`, resolvers.
- `plantuml/05_componentes.puml` — proyectos .NET y dependencias.
