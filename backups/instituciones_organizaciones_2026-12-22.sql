-- AVISA · volcado Neon (2026-12-22)
-- Tablas: core.entidades (catálogo de instituciones) y core.organizaciones.
-- Nota: core.entidades NO tiene FK hacia core.organizaciones.
--       core.organizaciones se vincula 1:1 con core.actores por actor_uid.
--       El vínculo institucional se resuelve por nombre/siglas o vía core.casos.entidad_id.
--
--
-- PostgreSQL database dump
--

\restrict ypZb0RsJlLQ0rhKl9pKwWuDuEfa9EShDnz216G3n3JN6lddYlbp3AElPD0OfdcT

-- Dumped from database version 18.7 (70668ff2)
-- Dumped by pg_dump version 18.7

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: organizaciones; Type: TABLE; Schema: core; Owner: -
--

CREATE TABLE core.organizaciones (
    actor_uid uuid NOT NULL,
    ruc character(11),
    razon_social character varying(255),
    representante_uid uuid,
    numero_integrantes integer,
    expediente_ospa character varying(50),
    estado_ospa character varying(50),
    vigencia_desde date,
    vigencia_hasta date,
    fuente_sync character varying(50),
    ultima_sync timestamp with time zone,
    direccion character varying(255),
    fecha_constitucion date,
    tipo_organizacion_id smallint,
    inscripcion_sunarp character varying(30),
    n_embarcaciones integer,
    n_armadores integer,
    foto_url character varying(500),
    perfil text,
    abreviatura character varying(50),
    facebook_url character varying(500),
    region_id smallint,
    CONSTRAINT organizaciones_check CHECK (((vigencia_hasta IS NULL) OR (vigencia_desde IS NULL) OR (vigencia_hasta >= vigencia_desde))),
    CONSTRAINT organizaciones_numero_integrantes_check CHECK ((numero_integrantes >= 0))
);

ALTER TABLE ONLY core.organizaciones FORCE ROW LEVEL SECURITY;


--
-- Name: TABLE organizaciones; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON TABLE core.organizaciones IS 'Organización inscrita como actor colectivo, con su RUC, base legal, integrantes y situación ante el registro de OSPA.';


--
-- Name: COLUMN organizaciones.actor_uid; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.actor_uid IS 'Actor colectivo del que esta fila guarda los datos propios de organización';


--
-- Name: COLUMN organizaciones.ruc; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.ruc IS 'Registro único de contribuyente de la organización';


--
-- Name: COLUMN organizaciones.razon_social; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.razon_social IS 'Denominación legal con la que la organización figura en el registro';


--
-- Name: COLUMN organizaciones.representante_uid; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.representante_uid IS 'Actor que ejerce la representación legal de la organización';


--
-- Name: COLUMN organizaciones.numero_integrantes; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.numero_integrantes IS 'Cantidad de integrantes declarada por la organización';


--
-- Name: COLUMN organizaciones.expediente_ospa; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.expediente_ospa IS 'Número de expediente de la organización ante el registro de OSPA';


--
-- Name: COLUMN organizaciones.estado_ospa; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.estado_ospa IS 'Situación de la organización ante el registro de OSPA';


--
-- Name: COLUMN organizaciones.vigencia_desde; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.vigencia_desde IS 'Fecha desde la que rige la vigencia registrada de la organización';


--
-- Name: COLUMN organizaciones.vigencia_hasta; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.vigencia_hasta IS 'Fecha hasta la que rige la vigencia registrada de la organización';


--
-- Name: COLUMN organizaciones.fuente_sync; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.fuente_sync IS 'Sistema externo del que se sincronizan los datos de la organización';


--
-- Name: COLUMN organizaciones.ultima_sync; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.ultima_sync IS 'Momento de la última sincronización con el sistema externo';


--
-- Name: COLUMN organizaciones.direccion; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.direccion IS 'Dirección declarada de la organización';


--
-- Name: COLUMN organizaciones.fecha_constitucion; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.fecha_constitucion IS 'Fecha de constitución de la organización';


--
-- Name: COLUMN organizaciones.tipo_organizacion_id; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.tipo_organizacion_id IS 'Tipo de organización según el catálogo, como gremio o asociación';


--
-- Name: COLUMN organizaciones.inscripcion_sunarp; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.inscripcion_sunarp IS 'Número de inscripción de la organización en el registro de SUNARP';


--
-- Name: COLUMN organizaciones.n_embarcaciones; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.n_embarcaciones IS 'Cantidad de embarcaciones que declara tener la organización';


--
-- Name: COLUMN organizaciones.n_armadores; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.n_armadores IS 'Cantidad de armadores que declara tener la organización';


--
-- Name: COLUMN organizaciones.foto_url; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.foto_url IS 'Enlace a la imagen de la organización usada en las fichas';


--
-- Name: COLUMN organizaciones.perfil; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.perfil IS 'Descripción libre del perfil de la organización, escrita en el origen';


--
-- Name: COLUMN organizaciones.abreviatura; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.abreviatura IS 'Siglas con las que se identifica la organización en fichas y reportes';


--
-- Name: COLUMN organizaciones.facebook_url; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.organizaciones.facebook_url IS 'Enlace al perfil de la organización en Facebook';


--
-- Name: entidades; Type: TABLE; Schema: core; Owner: -
--

CREATE TABLE core.entidades (
    id smallint NOT NULL,
    siglas character varying(20) NOT NULL,
    nombre character varying(255) NOT NULL,
    codigo_legado character varying(20),
    nivel character varying(15),
    estado character varying(20)
);


--
-- Name: TABLE entidades; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON TABLE core.entidades IS 'Entidad del Estado con la que se relaciona el sistema, con sus siglas, su nivel y su estado.';


--
-- Name: COLUMN entidades.id; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.entidades.id IS 'Identificador interno de la fila';


--
-- Name: COLUMN entidades.siglas; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.entidades.siglas IS 'Siglas con las que se identifica la entidad del Estado';


--
-- Name: COLUMN entidades.nombre; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.entidades.nombre IS 'Denominación completa y oficial de la entidad';


--
-- Name: COLUMN entidades.codigo_legado; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.entidades.codigo_legado IS 'Código de la entidad en el sistema anterior';


--
-- Name: COLUMN entidades.nivel; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.entidades.nivel IS 'Nivel de gobierno de la entidad: nacional, regional o local';


--
-- Name: COLUMN entidades.estado; Type: COMMENT; Schema: core; Owner: -
--

COMMENT ON COLUMN core.entidades.estado IS 'Situación de la entidad, por ejemplo vigente o inactiva';


--
-- Data for Name: entidades; Type: TABLE DATA; Schema: core; Owner: -
--

COPY core.entidades (id, siglas, nombre, codigo_legado, nivel, estado) FROM stdin;
2	PCM	PRESIDENCIA DE CONSEJO DE MINISTROS	E-001	Nacional	Activo
3	MINAM	MINISTERIO DE AMBIENTE	E-002	Nacional	Activo
5	MINCETUR	MINISTERIO DE COMERCIO EXTERIOR Y TURISMO	E-004	Nacional	Activo
6	MINDEF	MINISTERIO DE DEFENSA	E-005	Nacional	Activo
7	MIDAGRI	MINISTERIO DE DESARROLLO AGRARIO Y RIEGO	E-006	Nacional	Activo
8	MIDIS	MINISTERIO DE DESARROLLO E INCLUSIÓN SOCIAL	E-007	Nacional	Activo
10	MINEDU	MINISTERIO DE EDUCACIÓN	E-009	Nacional	Activo
11	MINEM	MINISTERIO DE ENERGÍA Y MINAS	E-010	Nacional	Activo
12	MININTER	MINISTERIO DEL INTERIOR	E-011	Nacional	Activo
13	MINJUSDH	MINISTERIO DE JUSTICIA Y DERECHOS HUMANOS	E-012	Nacional	Activo
15	RREE	MINISTERIO DE RELACIONES EXTERIORES	E-015	Nacional	Activo
16	MINSA	MINISTERIO DE SALUD	E-016	Nacional	Activo
17	MTPE	MINISTERIO DE TRABAJO Y PROMOCIÓN DE EMPLEO	E-017	Nacional	Activo
18	MTC	MINISTERIO DE TRANSPORTES Y COMUNICACIONES	E-018	Nacional	Activo
20	IMARPE	INSTITUTO DEL MAR DEL PERÚ	E-020	Nacional	Activo
23	ITP	INSTITUTO TECNOLÓGICO DE LA PRODUCCIÓN	E-023	Nacional	Activo
1	PRODUCE	MINISTERIO DE LA PRODUCCIÓN	E-014	Nacional	Activo
14	MIMP	MINISTERIO DE LA MUJER Y POBLACIONES VULNERABLES	E-013	Nacional	Activo
4	MINCUL	MINISTERIO DE CULTURA	E-003	Nacional	Activo
9	MEF	MINISTERIO DE ECONOMÍA	E-008	Nacional	Activo
19	MVCS	MINISTERIO DE VIVIENDA, CONSTRUCCIÓN Y SANEAMIENTO	E-019	Nacional	Activo
22	SANIPES	AUTORIDAD NACIONAL DE SANIDAD E INOCUIDAD EN PESCA Y ACUICULTURA	E-022	Nacional	Activo
24	DGAAMI	DGAAMI	E-024	Nacional	Inactivo
25	DGPARP	DGPARP	E-025	Nacional	Inactivo
33	DVMYPE-I	Despacho Viceministerial de MYPE e Industria (DVMYPE-I)	E-033	Nacional	Inactivo
34	DGAAMPA	Dirección General de Asuntos Ambientales Pesqueros y Acuícolas (DGAAMPA)	E-034	Nacional	Inactivo
35	DGSFS-PA	Dirección General de Supervisión, Fiscalización y Sanción (DGSFS-PA)	E-035	Nacional	Inactivo
48	GYGSF9	Gilmer Yauri Gestor Social de FONDEPES 966019954	E-048	Nacional	Inactivo
26	DICAPI	DICAPI	E-026	Nacional	Activo
27	DIREPRO	DIREPRO	E-027	Regional	Activo
28	DGA	DIREPRO - GORE Ancash	E-028	Regional	Activo
29	DIREPRO JUNIN	DIREPRO JUNIN	E-029	Regional	Activo
30	DIREPRO PIURA	DIREPRO PIURA	E-030	Regional	Activo
31	DIREPRO TUMBES	DIREPRO TUMBES	E-031	Regional	Activo
32	DRC	DIREPRO de todas las regiones costeras	E-032	Regional	Activo
36	GORE AREQUIPA	GORE Arequipa	E-036	Regional	Activo
37	GORE CALLAO	GORE Callao	E-037	Regional	Activo
38	GORE ICA	GORE ICA	E-038	Regional	Activo
39	GORE JUNIN	GORE Junín	E-039	Regional	Activo
40	GORE LA LIBERTAD	GORE La Libertad	E-040	Regional	Activo
41	GORE LAMBAYEQUE	GORE Lambayeque	E-041	Regional	Activo
42	GORE LIMA	GORE Lima	E-042	Regional	Activo
43	GORE LORETO	GORE Loreto	E-043	Regional	Activo
44	GORE MOQUEGUA	GORE Moquegua	E-044	Regional	Activo
45	GORE PIURA	GORE Piura	E-045	Regional	Activo
46	GCPLLÁLIAMT	GORE costeros (Piura, Lambayeque, La Libertad, Áncash, Lima, Ica, Arequipa, Moquegua, Tacna)	E-046	Regional	Activo
47	GORE ANCASH	GORE Áncash	E-047	Regional	Activo
49	MDM	MUNICIPALIDAD DISTRITAL DE MARCONA	E-049	Local	Activo
50	MDA	Municipalidad Distrital de Atico	E-050	Local	Activo
51	MDÓ	Municipalidad Distrital de Los Órganos	E-051	Local	Activo
52	MDS	Municipalidad Distrital de Supe	E-052	Local	Activo
53	MPL	Municipalidad Provincial de Loreto-Nauta	E-053	Local	Activo
21	FONDEPES	FONDO NACIONAL DE DESARROLLO PESQUERO	E-021	Nacional	Activo
55	ML	Municipalidad de Lima	E-055	Local	Activo
56	MSJ	Municipalidad de San José	E-056	Local	Activo
57	MS	Municipalidad de Sechura	E-057	Local	Activo
58	MV	Municipalidad de Ventanilla	E-058	Local	Activo
59	MD	Municipalidad distrital	E-059	Local	Activo
60	OEFA	Organismo de Evaluación y Fiscalización Ambiental (OEFA)	E-060	Nacional	Activo
61	PCCPPOJO	PNP Comisaría Chorrillos, Procuraduría, PRODUCE, OSPA José Olaya	E-061	Nacional	Activo
62	PMCPOJOARC	PNP, Municipalidad de Chorrillos, PRODUCE, OSPA José Olaya, Alcalde Richard Córtez	E-062	Local	Activo
63	PPMCACPOJO	PNP, PRODUCE, Municipalidad Chorrillos (Alcalde Córtez), Procuraduría, OSPA José Olaya	E-063	Local	Activo
66	PCBÓÑLD	Pescadores de Cabo Blanco, Órganos, Ñuro, lóbitos,Talara, DIREPRO	E-066	Regional	Activo
69	SENACE	SENACE	E-069	Nacional	Activo
54	MA	Municipalidad de Atico	E-054	Local	Inactivo
64	PDDOFIS	PRODUCE (DGPA, DGAAMPA, OAIPCS, FONDEPES, IMARPE, SANIPES)	E-064	Nacional	Inactivo
65	DGSF-PA	PRODUCE (DGSF-PA)	E-065	Nacional	Inactivo
67	PROCURADURÍA PRODUCE	Procuraduría PRODUCE	E-067	Nacional	Inactivo
68	RRGSF9	Rafael Rodriguez Gestor Social de FONDEPES 979326720	E-068	Nacional	Inactivo
70	WVGSF9	Willy Vidal Gestor Social de FONDEPES 945686509	E-070	Nacional	Inactivo
71	WVGSF9PDFM	Willy Vidal Gestor Social de FONDEPES 945686509 Pescadores del DPA Faro Matarani	E-071	Nacional	Inactivo
\.


--
-- Data for Name: organizaciones; Type: TABLE DATA; Schema: core; Owner: -
--

COPY core.organizaciones (actor_uid, ruc, razon_social, representante_uid, numero_integrantes, expediente_ospa, estado_ospa, vigencia_desde, vigencia_hasta, fuente_sync, ultima_sync, direccion, fecha_constitucion, tipo_organizacion_id, inscripcion_sunarp, n_embarcaciones, n_armadores, foto_url, perfil, abreviatura, facebook_url, region_id) FROM stdin;
0bd88f88-e6f3-45c4-9652-7868683a226b	\N	AMPA PAITA	3f604cc8-7aa2-4714-8d47-63227d353136	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
102fa7d8-c551-4b36-b8d1-149554c3b4f0	\N	GREMIO DE PESCADORES ARTESANALES DE CALETA LOBITOS	b19afe5b-53ce-4a54-a9e7-e6d435821b59	125	\N	\N	\N	\N	\N	\N	CALETA LOBITOS	1986-12-13	1	\N	125	0	\N	\N	\N	\N	20
08041e23-5f3a-48dc-b7f4-2dc5382cbbb1	\N	GREMIO DE PESCADORES ARTESANALES EL ÑURO	f290d343-49ff-4f83-a4fe-502fde2fa860	100	\N	\N	\N	\N	\N	\N	CALETA EL ÑURO S/N.	1992-04-29	1	\N	100	0	\N	\N	\N	\N	20
939142d9-823a-4e98-9c35-885b2d0542b7	\N	A.O.S. O.B. Chorrillos	c8a3a5f4-7678-4039-85e1-9ef6509912a1	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
6daa79b4-4ac9-4cf1-97aa-ad7a8d59d644	\N	A.P.A.M.B.P.	6feba672-8227-4e6b-98e3-dd4a4fe14375	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
eb3b72e5-559e-4cac-b41c-78fa37a7db02	\N	A.S.D.	2f77d2c0-3bae-4f77-9523-6a34691aa648	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
b4ff87d8-65ea-409a-af20-1e70f297cb94	\N	AAHH Márquez	467102a9-4351-44a0-8da1-38fea49a02b3	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
5a5cd27c-c374-4b54-905c-1f5c2e1240be	\N	AAMEC	ffa50b4d-19bb-4e9b-9ecd-73efc4e8490a	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
063ac749-0a90-490c-b267-c4a568d44f44	\N	AAPASR	38a789b7-5d59-495b-b12f-31204bc2f307	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
2706ac8a-d04c-44ba-b9cc-7f267f728cb6	\N	ABBAIA	71305b62-f899-4529-9d60-51ba7b074787	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
d0f32c14-7d1c-40f1-b0df-8cc2695aadcc	\N	ABPAC	320d00cd-0339-43be-925f-555f40a62f0c	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
e2a5e081-f22c-44f3-9899-073b84f0afd2	\N	ABPASA	0c0bf524-e0c8-475d-9852-4247c2d47f4b	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
c7cb94ea-5cdd-466c-ade9-b9b8751be3c5	\N	ABPUSA Pisco	d8816200-b31e-4598-9f1f-e3df03685778	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
980d6e92-0ae7-40cc-b4c9-e7b294c978f9	\N	ABPUSP	bc418b6f-6a93-4071-a48d-b1fdf979f4c5	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
3aa57af4-6d72-4bf6-98f8-1ae4c84aaae7	\N	ACOPE Parachique	4b406c20-7d2e-4ba0-891b-687c0b4b3054	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
c8808928-677a-4761-b261-2f054dc27b0a	\N	ADPASA	c7e1c216-d9cf-4f8d-8be2-94110418a6f3	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
7c0fa901-5e59-47d4-8a31-f299a52a1a49	\N	AGREMAR M	afe83c5a-ae2c-46c0-b3b1-0200fd7f0e49	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
99e8199e-b47f-4ea6-910f-d62c30845bc5	\N	AGREMAR Tumbes	3ab04823-decc-4b34-a9eb-9dc16f8b7585	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
42a519d9-f2de-4cd2-8ec5-6d4f1a46f411	\N	AMPASA	cd1c37f6-1d3e-47cb-9f95-07778032fd22	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
19080f0f-7f27-4f4a-8882-a795729e4794	\N	APAYEM (Asociación de pescadores artesanales y extractores de marisco puerto de Chala)	9a0af5e0-0a9a-480f-9143-e822c55ec05f	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
88f9c3d7-39f8-4585-ab65-24214b768962	\N	AASPAC	dfbba5c5-4ea5-4659-9d5c-8d1e10a5c020	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
bc7d6add-0df6-4f69-9c95-583d28766c44	\N	AAPASUR	63049e3b-3893-43b3-88b9-72b7032d5fed	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	AAPASUR	\N	\N
34c2a1b3-0832-4bac-b4e0-a7e18d8d038d	\N	ASOCIACION DE PESCADORES ARTESANALES DE CALETA CONSTANTE - SECHURA	a1f86abf-fb28-440f-8489-358dddebf316	50	\N	\N	\N	\N	\N	\N	CONSTANTE	2002-06-12	1	11007522	32	0	https://lh3.googleusercontent.com/d/145vtXFSA1eMMa-HnDRYQPVrXWiGVDzXH	\N	APAPAC-SE	\N	20
3bbaeffd-f7c9-44ec-82ca-989116e5c98c	\N	ASOCIACION MUTUALISTA DE PESCADORES ARTESANALES DE PUERTO NUEVO PAITA	3f604cc8-7aa2-4714-8d47-63227d353136	59	\N	\N	\N	\N	\N	\N	CALLE CENTRAL MZ. C LOTE 11 PUERTO NUEVO - PAITA	1999-09-13	1	115959	59	0	\N	\N	\N	\N	20
dcb71640-094d-48f7-a04c-0e6355bab4aa	20367044978	ASOCIACION GREMIO DE PESCADORES ARTESANALES DE CALETA ACAPULCO	3cf169fd-5b1c-4a49-a325-350333493a9b	22	\N	\N	\N	\N	\N	\N	PANAMERICANA NORTE S/N CALETA ACAPULCO	1998-04-11	1	2013944	21	0	\N	\N	\N	\N	24
f896de14-5b11-4beb-b762-89c10b6ab83e	\N	APEPAMARPA	e21e1947-4df0-4483-bdaf-4b33605ea1d2	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
ba966b1b-b4c4-45ca-9375-b8ab8999de37	\N	APESCAA Directiva	08df4334-b1eb-4a8d-b6ba-2932931c87b2	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
97c245e6-1006-4505-b546-72b231d347e5	\N	APESCAN	e6f9b784-c557-4560-91f7-d53310b9bd3c	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
2a479130-73b8-4089-84de-33d5310f82c0	\N	APROBENTO	6004ba86-c955-4c1d-bfa5-796148085417	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
d9daa921-6916-4be0-85ae-493eabf09bed	\N	ARAEN	2f3fdbee-33be-485c-8b7f-77c1effb6753	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
ea9ff081-9e1a-4329-aa1f-d5f62ef99429	\N	ARAENN	9e0937de-a8de-4f22-9c7c-125f1103d935	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
20ad1b00-421d-4fe2-b09f-7c4733c82038	\N	Asociación Sindicato de Pescadores Artesanales del Distrito de San Andrés	6883a66a-181a-41ca-b8b2-21c848377fe4	\N	\N	\N	\N	\N	\N	\N	\N	\N	3	\N	\N	\N	\N	\N	\N	\N	11
5976b4dd-0e61-4aad-82c2-07e6c2c677b2	\N	ASPABSA	394f0a4a-908d-468b-8444-af364a75fd82	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
254d398a-6ed5-49ca-90fd-7894eedeadd6	\N	ASPADSM	f1064af0-e6d1-41d3-9811-a085fb3f6604	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
a673d843-b9f3-4c14-a3e4-56c1234cabd7	\N	ASPAQA QUILCA	ccf59838-58f5-42b8-b7e9-e3bac22abb08	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
6ab5ae85-6e40-4792-99f0-2a2c59943978	\N	ASPARTPU	277ee35b-c74e-47e2-975a-d1ddef0a1e36	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
d01cb57b-a873-4d5c-ad7f-0d28373999cb	\N	ASUPRCA	1ae162f6-d492-4523-98c4-ab6032b2ea21	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
978c4ec7-60cd-45c3-a0bc-87c60f36c48e	\N	As. Pescadores	a3228459-194a-4776-8ef7-694025237678	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
d5f013e7-deb1-46b1-bcf6-5a9745d2eb2d	\N	Asoc. Bolichitos Morro Sama	d6111714-775a-42f4-bc50-2550645677f8	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
6f4ee724-fe75-4aee-bf2a-247aa265bc24	\N	Asoc. Cortinero	d06554fa-9e59-42d2-aa99-c57c20f13365	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
6c99ee4a-dad9-4d1e-9b90-253fb578d219	\N	Asoc. Cortineros Artesanales	654cf2e3-7411-40bc-9376-5c48097b48bd	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
95ab13d0-d312-46b7-a269-5a8cfe2eea73	\N	Asoc. Cortineros de San Andrés	e92636e7-e7c2-43f0-9f10-7a89fbc3db7f	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
a41498c9-6f41-484f-991b-7590ba2e8d7d	\N	Asoc. Empresarial Gamarra	df8c8d86-ffd9-44c1-8e62-bc2127b142b6	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
ccd998fd-1c25-40fb-b1e8-8f2da0639198	\N	Asoc. José Silverio	de4362f7-2a40-497e-8f66-304a77620de4	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
a8d958a4-dba2-48ce-9b12-51b1b2bd0802	\N	Asoc. Manipuleo OPA	cb923769-e3b5-46d2-ae15-26b0387f2d2d	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
fc93edd1-4909-44e6-bc4c-5d677c59d83f	\N	Asoc. Nac. de Armadores Artesanales	a78a8973-5011-4eda-813b-f68aada66068	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
c4e07dad-89cd-40ec-b4b3-a6f4ee6dd37b	\N	Asoc. Nacional Pescadores Artesanales	8d3ef5a4-5890-4104-bcf2-1874ce7698bf	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
392713d5-700f-421f-827e-a9c61a4b7170	\N	Asoc. Pescadores Artesanales Cortineros	f06d6ca4-491c-4a47-84e1-f52f39c24a5b	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
b8e425d1-e1fc-45d8-aee9-3248035b8a10	\N	Asoc. Pescadores Artesanales y Cortineros Sechura	a9f4636c-4eee-451e-aa53-0f0b8f06fbaa	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
c1b947a7-6839-430d-b1fe-996b72bc5269	\N	Asoc. Pescadores de Redes Cortineras	c262c2ba-7624-4ce9-ade9-63df9bb9cf09	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
016a352b-10b2-4f83-98a8-299b6e216959	\N	Asoc. Red Cortineros	076f349c-57e6-4e85-8324-8b264552a4b8	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
f926f439-ed8a-4268-bfdc-77025710e671	\N	Asoc. de Armadores Sechura	a8852053-7bfb-4a0d-8c87-c6582e3ba8dd	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
a3e214d4-bdda-4a7e-9ccd-913a89107261	\N	Asoc. de Armadores de la Pesca Artesanal del Sur	63d1f1d2-adba-493f-9dd4-a149dcb03d4d	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
4fa2e4d6-8ce1-4c0a-a92e-54c63804070c	\N	Asoc. de Buzos del Puerto de Pisco	d5dea9d7-94dd-4472-9a5b-49b4a854c378	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
23e3f9f7-56d9-4fdc-9568-7485dbd981eb	\N	Asoc. de Consumo Humano del Perú	228d9752-bac3-417c-ba69-ac48fbe22dc1	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
8204f78b-6f09-4f91-b30e-74038f90a9ed	\N	Asoc. de Pescadores Art. de Belén Chincha	ef9fec81-1e9b-48db-a266-29a50b6debc2	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
70a98060-5fc9-406d-8795-1f1ca6e2cfda	\N	Asoc. de Pescadores Artesanales San Pedro Sechura	abdcdec4-ebe2-483f-b3e8-1305cf06e1ed	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
17dce7ee-9b73-4726-852a-29e1374ee534	\N	Asoc. de Pescadores Damas de Chorrillos	f80ea591-a6c3-4bbe-a42a-79703b6b3958	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
d5dec53e-c95c-4247-8dad-85bfb8d1c245	\N	Asoc. de Pescadores José Olaya Balandra	432d986c-9a52-41b0-a718-06ea0b8f5a16	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
78fdf61f-5ca1-45fc-92bc-0ab01053c1f2	\N	Asoc. por el litoral del Puerto	cf66dae7-7454-4dff-bf1a-ab396ab6c317	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
cc422858-347e-48ad-9b86-593ac4503721	\N	Asocarpechi	f75a5f0a-2b24-4db2-b3ef-4e9464afc02e	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
31bb771c-768c-4361-9249-d4f2540f76f2	\N	Asociación Armadores Sechura	fece0d31-8014-40a3-a42e-0d48b1ee262f	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
679ffc79-1fb3-4e4f-a468-ddd0e8b708c6	\N	Asociación CHD del Perú	de5ac31a-3b1c-49a6-aa2c-e26b2cfdc8f9	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
0c8b221e-c52a-4a84-89cc-51b0d03b90fe	\N	Asociación Gremio de Pescadores Artesanales Extractores de Mariscos de Lomas	76110403-6bac-45e4-9483-df36a95c8da3	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
951c2720-82d9-48c2-8d29-1b82c9f9ab05	\N	Asociación Nacional de Armadores Artesanales	d95a9864-bf1a-47a4-ba1a-c941554ddbd4	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
5787d7a6-2462-4867-980e-d26cabf4b2a1	\N	Asociación Nacional de Armadores Pesqueros de la Ley N.º 26920	d9c5c782-6b8b-4a7a-a54b-ab54402f332e	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
42270b44-099a-4fc1-a6e9-94d9044cb7bc	\N	Asociación Paita	70bd22c7-5d52-4add-b31a-d6ef3f93c927	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
3674ca49-5ec2-4c29-9f49-8c2480ea6b9d	\N	Asociación Pescadores Artesanales de la Caleta Morro Sama [dudoso]	f19e3907-95cb-4b62-bc18-fa1dd638f7f3	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
1b5f1743-b5c2-42c4-a6cd-f2111fb84081	\N	Asociación Pescadores Sechura	2de712ea-4178-4b46-8e6e-8676cb2e7a12	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
a7d38f15-d454-4cc5-a5b3-88b27f8b5e8d	\N	Asociación Pesquera Artesanal Cortinero	35be9ad0-149d-4a7f-9639-97eab8ea53f4	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
37e19abc-f8bc-4a8f-a68b-b21f5acdd080	\N	APEPAC	2f6e5ff4-b65b-49c6-a1e6-d3e0607c6062	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	APEPAC	\N	\N
1c51f29d-80c4-4342-8ba8-d4995f96f0d1	\N	ASAPECH	a9042296-41c9-43ad-8bb7-831252c4eef2	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	ASAPECH	\N	\N
d90e4b91-7871-473d-abfa-2756306f2890	\N	Asociación Enso Galán	18bac94a-7cf2-47bb-a246-5e08250773ed	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
af74c5a4-cad7-4ae8-be36-69b54684c5ec	\N	Asoc. Pesca Artesanal Sechura	c6464b66-dd44-4ba7-a58b-080524a3d139	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
9aa1776a-86b3-4949-bca4-3d3e5fcb3660	\N	Asociación de Armadores	80acd579-79c2-43a8-addb-3f8bfede24ff	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
4bd216d4-ac5e-4559-a1ed-d94603afb405	\N	Asociación de Armadores Artesanales	d0dde809-bd58-436c-b887-af651217ff76	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
f7ce342e-a8ed-410e-b46a-ac387d569905	\N	PCM (SSGD)	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
e0109692-d0db-4127-892e-adb34db40e9f	\N	Congreso de la República	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
d995a105-d967-4834-8bd7-c479ae619a15	\N	Asociación Unificada de Pescadores Artesanales de la Provincia de Sechura	947c50fa-9bc4-43d5-8afc-ddb41db5a95e	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
a6237ceb-a1a8-46fe-991b-8e7c9ed73d00	\N	Asociación de Armadores del Puerto de Chiloé	3e6aaa91-a280-42cb-875c-f546f135f45b	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
6e835c74-ce02-4b6b-bf6f-8a754a816cf4	\N	Asociación de Pescadores Artesanales de Pucusana	c67fd97a-5261-448b-bf68-516dfde6c05e	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
20ffa832-2ff5-4e77-8dd6-ef0055ba6c75	\N	OSPA APARMACEIQ / Macro Sur	6813ea8b-7a42-4a4d-870e-8266758e91f3	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	4
ff78fcd6-64c4-480c-b158-50a0744e70c3	\N	Asociación de Consorcios de Exportación Multisectorial del Perú	fd057867-02f0-491e-a1a0-a548661d693c	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
a8238bcd-dadd-4f9c-91bb-3cd4e5740438	\N	OSPA José Olaya Balandra	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
cb206565-68d4-46f8-a93c-77bf286d071b	\N	Asociación de Pescadores	e8aeb45b-30d0-4e00-87bc-c1cd3036ff7c	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
172b20e2-3a91-4ead-808c-5c10bcafd836	\N	PN Compras MYPErú	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
bbdc9130-6ae1-4185-a883-9a7b63681138	\N	Asociación de Pescadores de Morro Sama	a77b62d3-f2cb-490c-991a-f9a90fc13b1e	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
3ef92304-aa97-4f69-b325-179919d4486c	\N	OSPAS DE LOMAS	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	11
3b74805b-f31f-413b-a549-967635af6830	\N	Asociación de Proveedores de Productos Hidrobiológicos del Perú	d3daca37-6985-42a3-ac4b-f287c101aefe	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
d7783f90-df48-4509-b5ad-ad122ed5e394	\N	Dirigentes y representantes del Asentamiento Humano 15 de Enero (Chilca)	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
23647f5c-4770-423d-b95a-45ae876986a6	\N	Coop. Pescadores Paita	fd50855a-0e7f-4cf0-938b-43f52195a605	\N	\N	\N	\N	\N	\N	\N	\N	\N	4	\N	\N	\N	\N	\N	\N	\N	\N
264df84b-eb2e-461d-a616-473a69e0a7e9	\N	Coop. Pesquera San José	f5764602-316b-43cb-afd8-f2ddf87d92c4	\N	\N	\N	\N	\N	\N	\N	\N	\N	4	\N	\N	\N	\N	\N	\N	\N	\N
786e8449-10fb-4768-afb2-18627f67efc4	\N	Cooperativa Cotico Perú	773de150-8fb4-4574-9fd6-7863eb1e1d9f	\N	\N	\N	\N	\N	\N	\N	\N	\N	4	\N	\N	\N	\N	\N	\N	\N	\N
a1f6f6e7-54e8-428a-ad98-655f83e5d769	\N	Cooperativa Pesquera San José	c8d37f26-45c0-4bc6-836d-5a33b2aa1bd2	\N	\N	\N	\N	\N	\N	\N	\N	\N	4	\N	\N	\N	\N	\N	\N	\N	\N
bec30f7e-c56b-4e23-a0d3-0221e3fb632b	\N	Cortineras San Andrés	73fd12b5-1f8c-424d-b6ab-c394c2b0ea9e	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
8a2e9b14-e7e5-4a50-9b9a-1844023c7f62	\N	DAP - Morro Sama	dfbba5c5-4ea5-4659-9d5c-8d1e10a5c020	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
23232170-ec27-48d5-820c-5074750172ce	\N	FIMEPAP	fbbc8f53-54ff-4c69-bff4-462f537de330	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
f430c6b0-7b96-4f2f-bc9a-48233c7daee9	\N	Asistencia Social	4885762a-dad6-4178-bcdf-6fc42622e2a7	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
edf1b7e2-7183-400e-b569-15f7e3cef6be	\N	Asociación de Armadores Artesanales y Pescadores Morro Sama	dfbba5c5-4ea5-4659-9d5c-8d1e10a5c020	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
0f0e1d7b-0f20-47b0-90e5-044972e78586	\N	Asociación de Pescadores Artesanales Dedicados a la Extracción de Pota, Perico y Otros Parachique – La Bocana	7c7f86a1-3932-4636-ba91-f461bd133eae	9	\N	\N	\N	\N	\N	\N	CLLE JOSE OLAYA N° 207 PARACHIQUE - SECHURA - PIURA.	2015-05-15	1	11147796	8	0	https://lh3.googleusercontent.com/d/1zm8tGYpcCClKJYt6wxvEbGVRvhzw4Lxo	\N	APADEXPO PARACHIQUE LA BOCANA	\N	20
5c4c2305-94bf-462e-9e27-4abe24ddae1c	\N	Asociación de Armadores Artesanal de Pesca de Consumo Humano Directo del Perú	651bc8d9-c36b-4f17-a8f5-faef7dfed14e	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	7
26137791-56ee-4595-a9b4-b67508626c4f	\N	Asociación de Armadores Industriales	6b0c0ebb-34e2-480e-8515-1b8020c1d4f7	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	14
316ca75a-935f-4515-a9d0-1cb35041e454	\N	Asociación de Armadores Industriales de Madera y Consumo Humano Directo	e1fa2f3c-3c36-45cc-af21-2e2426e1e511	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	14
43d8ee54-88d3-468e-b1ff-ef7830996b66	\N	Martín [Apellido por confirmar]	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	12
47bbcdda-5c9f-487e-bc62-2aeab299307f	\N	Asociación Agrupación de Micro Empresarios Confraternidad (AAMEC)	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	AAMEC	\N	15
68b895d7-3651-42f9-a5f6-8b08e57ad81d	\N	Westlawn Perú S.A.C.	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	14
7508c2ca-f8e7-4470-bd44-f31aac519815	\N	OSPA Asociación de Bolichitos de Marcona	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	11
7594b854-4029-46fa-af0c-80bc324e10f9	\N	Armadores artesanales de Piura y Lambayeque no inscritos en DS 006-2016	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	14
7ac74ce1-b39c-4ff8-ae60-644700d0475c	\N	Federación de Comerciantes Autónomos del Mercado y Afines de Villa Belén (FECAMAVIB)	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	FECAMAVIB	\N	16
7d52d5eb-77e8-4d30-a13d-bf7502673ad7	\N	otros dirigentes	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	20
861fb11c-5445-44c0-962c-091360dda370	\N	Empresa ACERO AMERICANO S.A.C	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
86c57660-a5f7-486b-8b8f-f25f17ce69d1	\N	José Ricardo de la Cruz Lezama	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	12
96ae9eaa-188c-4a43-969b-413097a57c21	\N	Sindicato de Pescadores de Chimbote José Olaya Balandra	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	2
aa3fb0b3-bc59-4938-81de-77ec40cdc256	\N	nombre y apellidos] — Dirigente del Sindicato de Construcción "15 de Enero"	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
abc49fc2-7070-40a9-ba2e-deaebdf7100e	\N	OSPAS DE MARCONA	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	11
bc13689a-f651-43fa-bbd3-9f779ac2f492	\N	Asociación de Buzos Artesanales Isla Blanca	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	2
c15d3b26-d7a1-40cf-aff4-cb6e14a33bf2	\N	Pescadores del DPA Huacho	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
ce3b925e-32eb-45c2-8a15-7486c976eafa	\N	ADARPESCA	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ADARPESCA	\N	15
d9995dce-1d1f-4532-bba4-eec2259609e3	\N	OSPAS DEL CALLAO (ARAEMM, ARUPACC, ARAAPESCA, ENTRE OTRAS)	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	7
deaede79-a1d9-45c7-8f51-3947308d1262	\N	OSPAS de Paita y Piura	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	2
f9b71d05-7694-4c0d-bd7c-3f6ad8e2856f	\N	OSPAS de artes pasivas del litoral centro y sur	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	20
6ad3c773-4d63-4b7c-9941-a89ff5ac67d4	\N	Federación Pescadores ZMC	e107d3ba-7534-41ef-bd03-5fa6611e0bdf	\N	\N	\N	\N	\N	\N	\N	\N	\N	2	\N	\N	\N	\N	\N	\N	\N	\N
8254e5e2-68ad-411e-88b1-821aa842f377	\N	Gremio	33aa25f9-e3d4-4f00-a851-b709a434df13	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
7282d9bc-3667-4bf5-89cb-0a6da589733f	\N	Gremio Ancudipa	c31ff7ce-3a3a-4758-93e3-9e6d66b30ae0	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
e98a3c2c-7cf3-4854-91ee-088235c58bee	\N	Gremio Parachique	49c4c064-7b1a-4343-93bb-336216aa3f30	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
7bdd046c-ef94-48f0-a18d-d8b7fee48278	\N	Gremio Pescadores	3160ca35-cac1-4352-9961-6899b5725be7	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
7000ad29-850c-45f1-8f1a-3e82c05509de	\N	Gremio Vice	c5788fb5-28a4-46bc-a79d-90e0b0993c84	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
7f056b60-73a8-4ee8-a8fc-2bb543549d63	\N	Gremio de Pescadores	4eb316bd-b74c-4491-be8f-26d5b04759a1	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
8dea4c79-625f-496d-abb4-9c2984e4a1c8	\N	Gremio de Pescadores Parachique	14eaa0a5-9dcb-466a-9df9-704bcccf10e9	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
433634b1-d92d-4769-b716-026114dc23d8	\N	Frente Nacional de Defensa de la Mype	b827b065-42bb-4cea-90b6-a3f785194363	\N	\N	\N	\N	\N	\N	\N	\N	\N	2	\N	\N	\N	\N	\N	\N	\N	15
fe93456c-5a5e-4308-ab2c-3d4c7aec9260	\N	OSPA APEPAL (Asociación de Propietarios de Embarcaciones Pesqueras Artesanales del Pto de Lomas)	776dff36-7a02-45bb-a71c-e70abbe3321a	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
c86ec2db-69ee-4495-83b3-98962af1968a	\N	Presidente de la Asociación de Armadores y Pescadores Artesanales	4e608803-47fd-452f-8310-e48f376df324	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	14
270d6ecf-4f02-4ab1-8856-10680ad0d68e	\N	OSPAs Tumbes	b0fd885f-bb66-409a-b57c-46aa4f53fb36	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	\N
318f7260-ced2-4b0d-bbb9-a0e7f0480f93	\N	Sindicato de Pescadores de Chimbote y Anexos	adad0530-c636-4f69-971d-5f7716d1bd40	\N	\N	\N	\N	\N	\N	\N	\N	\N	3	\N	\N	\N	\N	\N	\N	\N	2
030ae355-72d3-4ab2-97e0-5c9fc94dd8fe	\N	Asociación Nacional de Pesca Artesanal Base Parachique La Bocana	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	https://lh3.googleusercontent.com/d/1PezvJqwom0rO9dwXKPk9qxnCVWc6RY7E	\N	ASONAPAB	\N	20
11fad437-62bb-4009-b6f1-4181e8b292c5	\N	Asociación de Pescadores Artesanales de Ancón- APESCAA	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
dd7ea8ca-cdfc-43f1-af2f-d24ec551d1a0	\N	SPAEMPA Atico	4533a692-e14c-4b4a-aa11-9732dbcb92e9	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
fd3fd390-a282-4942-b895-4bc1c512a240	\N	Sindicato de Pescadores Artesanales	8ca6030f-d99f-4e62-98c3-032715268898	\N	\N	\N	\N	\N	\N	\N	\N	\N	3	\N	\N	\N	\N	\N	\N	\N	\N
cef709e1-cb08-4818-a2ef-d54f69b53745	\N	Sindicato de Pescadores San José	456c46dd-7065-4f07-9071-d316f9f86ba1	\N	\N	\N	\N	\N	\N	\N	\N	\N	3	\N	\N	\N	\N	\N	\N	\N	\N
12ccf5ee-c03e-4f40-a039-305de1267a62	\N	Asociación de José Silverio Olaya Balandra Chorrillos	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
cfcc90f0-cd43-4ab4-9223-88eb45e7edfa	\N	Sociedad Nacional de Micro y Pequeños Empresarios	92b55b7f-537f-47cf-a2f8-ab4a9626849c	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
bf746ddb-e7bc-4323-ae97-4db88fc54609	\N	Asociacion de Pescadores Artesanales Santa Rosa	51098fca-2d0b-4b34-8787-17a3a53a8324	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
f331d9c0-4419-4415-ad9f-ecdd6dc7903b	\N	Asociación Nacional de Empresas Pesqueras Artesanales del Perú	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	https://lh3.googleusercontent.com/d/1hG0qiT5AQqMV_rHYtk4dhymjHKeqnkXS	\N	\N	\N	\N
5a4c7ecd-10d8-4407-9ca6-a74cf4708698	\N	PNP	d19b4021-a208-4177-a3c9-0ccf4cf51c02	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	PNP	\N	\N
654ae314-5e3c-4c4e-9dba-6fa200d00ba4	\N	Vicepres. OSPA Bahía de Casma	fe5c80e1-3138-41a6-ac27-8a48015236a3	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
79a71c74-ba0a-439a-9f29-76e218d0dcf8	\N	Latinsier	40299c6b-53a1-4c0e-8ae3-c90fe034bcf7	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	LATINSIER	\N	\N
1e44a62a-1d4c-4f9d-9017-d3afe9315a42	\N	Comité de Buzos y Tripulantes	2894c40c-2297-4a9e-99f2-6c72d7930353	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
abf2a8c3-de3b-462b-9cba-e648bdd6577f	\N	Organización Mujeres de Fuego y Manos Libres Tacna	31daf056-beb9-442e-b9f9-04041a47310a	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
ac9a3a12-d454-466d-9cfb-0a48745874e9	\N	ONG Sociedad Peruana de Derecho Ambiental	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
04de8d8f-cc14-47c0-a35c-205df2fff83f	\N	Asociación de Exportadores y Acopiadores de Productos Hidrobiológicos y Artesanales del Perú	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	AEPHAP	\N	\N
6ca24073-407f-4623-a84e-c29e81dd6c6e	\N	Sindicato Unificado de Pescadores Artesanales del Puerto de Ilo	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	SUPAPI	\N	\N
dab8b2a9-1908-4584-aa17-23caba9cdd0b	\N	Asociación de Pescadores de Altura del Puerto de Ilo	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
101bdb05-f1d0-4a44-979b-57b9876e7423	\N	Consejo de Maricultores de la Bahía de Sechura	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
e6a20c47-2131-48a8-ad65-a90a067bcc3e	\N	Federación de Pescadores Artesanales AMYPES de la Bahía de Sechura	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
39190fae-5f8e-4727-90d5-a1be2d5e3074	\N	Asociación de Pescadores Artesanales de Mariscos "La Perla"	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
f4668280-978e-402f-be2e-26e62c8fd676	\N	Asociación de Pescadores Artesanales del distrito de Aucallama	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	APADA	\N	\N
a0ec7011-a0d5-480b-88e4-2749a31df5a7	\N	Asociación Pescador Artesanales Baja Pesca y Embarcaciones	961d7ad7-adb6-44ef-828b-766526939ba7	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
ea76aadf-38f8-4720-a83e-6adc9f93a534	\N	Asociación de Paseo Turístico Perla del Pacífico	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
bebc2843-c6ec-4561-b1e4-921d8082c82c	\N	ASPADSO	5b10ce03-9d01-4eee-9252-4d70d98eef48	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ASPADSO	\N	\N
c73d9110-e517-4759-847e-66574cfb4ed0	\N	APBASA	5b0d5a77-d217-4ced-89f6-67b4b0c6f0d3	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	APBASA	\N	\N
112bb5ff-ca1b-452a-b511-d339a8037b4a	\N	ASPRAC	91cb652e-ac7c-43db-95d3-0c8c3e200b26	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ASPRAC	\N	\N
1b8c9629-3b83-41be-b70c-f9a3990797e9	\N	ARENA	c0907fe8-c738-47e3-a2b0-5fbed0bb8053	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ARENA	\N	\N
ed24172c-2365-45fc-8858-0c05d002df66	\N	PAC	2496108a-98da-44c1-8862-86fb9d1499ae	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	PAC	\N	\N
98af1f1d-bd45-4a16-aadf-456b4f083178	\N	Gredepapespa	79784dbc-1602-4863-b742-a3556b78135c	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	GREDEPAPESPA	\N	\N
bb77e50e-ecf2-43a7-8c13-a4fe60f06479	\N	PNP - DIVOPUS Piura	bfa392df-f87a-49a2-a427-f07acd7c1f9b	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
f8e870f9-9b21-480a-9a75-21ccf357e4d5	\N	Subprefecto Provincia de Casma	16903716-6f41-4dce-9e07-a3df8e2f1946	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
1159a3be-5d33-4816-a0fb-c5e1e44e0239	\N	Gredepejorpa	79784dbc-1602-4863-b742-a3556b78135c	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
aebd9c98-2d15-4268-b399-e7cb2a2876ce	\N	Asociacion de Armadores Artesanales del Peru	a258d54b-ed34-4e04-9fd2-ff38c1974006	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
9e734f87-bdef-41e5-ac85-7dfbf1542d31	\N	Federación Nacional de Gremios Empresariales MYPE del Perú	e1fdf8ac-9c50-462d-9372-34c3323b22ba	\N	\N	\N	\N	\N	\N	\N	\N	\N	2	\N	\N	\N	\N	\N	\N	\N	4
fe757087-33fb-40d6-92c2-ecec44043907	\N	Federación de Pescadores Artesanales Marítimos Embarcados y no Embarcados de la Región Tacna	e137a6d4-60d3-4f48-8cb7-3da3c8de208c	\N	\N	\N	\N	\N	\N	\N	\N	\N	2	\N	\N	\N	\N	\N	\N	\N	23
34874664-ee5a-44be-9d0d-d1aefad42694	\N	Friomar S.A.C	6458dc2f-56ad-4b72-98fd-881f1bc426d2	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
cb1c3a33-ec9e-45f4-904b-17a08fb00709	\N	GTP	73ed61bd-2a0c-4c1b-bf68-3af14e67103a	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	GTP	\N	\N
62df3e55-5d9a-48ce-b64c-4d19efad8d9b	\N	COPMAR	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	COPMAR	\N	\N
48d270d0-cf77-4225-a3e1-710482d6c679	\N	Asopep	a9042296-41c9-43ad-8bb7-831252c4eef2	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ASOPEP	\N	\N
33bc9af3-2b17-444f-9b30-028db8777002	\N	Comité de Defensa de Sechura	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
59099f31-88f6-4edb-a78c-cf546d43275f	\N	Comerciantes del Mercado Modelo de Chupaca	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
0053552a-3757-4dad-87d2-08e6cbe79ed3	\N	OSPAS DEL CALLAO	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	7
0126b75d-c357-4e5c-9b67-ae36fde4949b	\N	COMPRAS A MYPERÚ	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
134603ba-76c1-4baf-94ae-f32e264dfa4a	\N	SERNANP	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	SERNANP	\N	20
dc561f90-aae5-4c92-9b69-7ad131d75f2a	\N	Humberto Bustamante Huapaya Asesor Técnico	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
33acbc7c-01c9-4695-990c-4f66ff90861e	\N	MININTER	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	MININTER	\N	\N
56ba3fab-e018-4225-bf58-de461421a8b6	\N	OSPAS	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	OSPAS	\N	\N
5eebb4ac-7bd8-4959-8983-fa36e21e44bf	\N	PNCMP	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	PNCMP	\N	\N
90c39a93-4911-438f-b52e-0e4e7deb08fc	\N	Prefectura de Piura y Subprefectura de Sechura	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
e44b33ee-48e5-4f00-a839-b05ff25c6c1a	\N	Sector Pesquero Artesanal del Norte (Caleta Grau	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
03187ea0-fc92-44c4-93fc-6acd648fd832	\N	OSPAS del litoral nacional	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
b5938cd8-5820-415c-85a3-b846f45b298c	\N	OSPAS de la zona	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
143ea28e-bb6d-4b53-b521-55b49dc7d667	\N	AGREPESAR, Máncora (Piura)	c92a2665-6c85-49cc-98da-25d99adf2050	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
f9f68269-52d6-4fd6-a20e-d199727b5738	\N	OSPA nueva	3bfa073f-b6bb-448e-9b5c-aaeeb677c0a9	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
aa31c717-b275-4e13-a7e7-be261e2f0ee8	\N	Fredemype. Convocante del plantón nacional del 10 de agosto, por supuesta cancelación de contratos adjudicados y multas a MYPEs	0a98d182-4288-4b30-81f9-db66b1d9cb86	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
1e59632c-e7d2-4b10-b04d-17c21adc2134	\N	Pdte. del Comité de Recursos Hídricos del Río Yuracyacu	bda7d077-e40a-4d85-b0fa-9308fad97fca	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
90dca1c5-bf07-4eb2-84a4-c56d2b8f5f2e	\N	las comunidades campesinas (excandidata a senadora por Alianza Venceremos)	db4d52f1-9329-446d-b51f-4065e4434c39	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
307a1542-c456-4eba-b71c-3232a735047c	\N	Cooperativa Pesquera JEHOVA Rey de Reyes La Islilla Paita	87ea1697-5ae0-43ff-a8ea-cb38aba32a1d	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
fa6aa461-d8d9-429d-9a46-ce2fae0600e9	\N	cooperativa de altura de parachoques	5d8b3536-72d1-41d0-90ec-d977f60714e4	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
23eae1dc-2b69-416f-9c2f-9635639ef700	\N	Civil Desarrolladora Lima National Industrial Park S.A.C	5af82dfd-25e8-418e-abdb-b28b942ef5d2	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
23c0e87a-d482-44f2-8792-41a1232b2ac6	\N	Federación pescadores Artesanales, Ancestrales y Tradicionales de los distritos de Ventanilla, Santa Rosa, Aucallama, Ancón y Chancay	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
a3c45ea0-1743-41c4-a1b5-c385ae945070	\N	Armadores de la Industria	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
ad7c8224-b214-4f4d-bf34-ae0656e2950e	\N	Acuicultores afectados de Pariahuanca	cf89810f-e0ca-43ae-948d-6d84b5d850df	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
0eec91a8-48cb-4e4e-bee7-6f9181e8ccc7	\N	Gremio de Pescadores, Armadores y Buzos de Sechura	08b741ff-a480-4534-b5be-4f8ab3c811e5	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
a44efd18-6137-4612-92c3-e74329769a22	\N	Subprefecto Provincial de Sechura (veedor)	8aacd6d1-7b5c-443a-8f60-3a1ece9a1cdb	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
29f481d8-b152-4612-b9e0-1b76c688b413	\N	MINDEF	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	MINDEF	\N	15
3f29748f-0ff6-43ed-bab1-58a9dfa42447	\N	Asociación de Extractores de Mariscos de Pucusana	c8f09b52-1496-48d0-8c0e-c708c8496870	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
21016f86-a710-4cf4-b167-a8d4fd4e61dd	\N	Sindicato de Pescadores y Conexos de Pucusana	e730dcac-cfb0-40ec-9495-bc4a72d93fae	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
8c48f5a2-cb2b-4443-a5ad-6393f57506a8	\N	gremio de pescadores de Pucusana; directiva a cargo de la administración del DPA	03e121b0-5978-4504-978f-44613d2be683	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
0b91e621-89a3-4715-91f1-7b03d30acd75	\N	Asociación de Pescadores Artesanales Maricultores (turismo)	25265573-717c-4a59-8d3e-e33f89c0fb47	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
411da845-1a64-4056-9865-83133fb41c60	\N	Asociación Única de Pescadores Artesanales de Coishco	1e5df48f-709e-49c0-a393-d34484c74335	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ASUPAC	\N	\N
a923f8cb-932c-490b-be76-f2cea31a11a3	\N	Asociación de Pesca de Altura / vocera de familias de pescadores	e321b96c-2f2e-4dc4-bd25-e970c7973e90	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
a009bea8-110f-4d9e-9d50-d984ddf406ee	\N	Asociación de Pescadores y Armadores Artesanales Pinteros y Cortineros (Chimbote)	9d259c96-b3ba-466f-9436-bc1902bd9827	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
c762de76-ffed-465a-8019-287b5222ae06	\N	pescadores artesanales de la caleta El Dorado	31c7a943-0c6d-47d2-bc19-fbcef01036b9	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
b8283ab7-f93e-4f9a-af26-7501d00379e7	\N	Asociación Chimbote Pesca – Trabajo, Alimentación y Medio Ambiente "Isla Blanca" (cerco)	3266faf9-88c6-4220-b166-d7544df6960d	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
729a19c0-4e41-48cc-b0ed-277f7058a8a2	\N	Asociación Regional de Armadores Artesanales Regionales del Callao	ddfd6272-fe46-4e34-9110-cc905bb8bb14	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
10d12cf0-8d0b-4e15-bea4-b748ec06a131	\N	Prefecto Regional de Junín	1291b79e-7434-4c0b-894c-7a98bedff78c	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
66295a18-4e9c-4bf0-a832-7192556503c0	\N	PCM-SGSD Junín	8046c40c-9517-4591-a02f-bb3bb2a3dfa8	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
7cb5c101-024c-48a0-8542-6349fe0a6dfb	\N	Frente Regional de Defensa de Tacna	7856407c-060e-49bb-a95f-b2d858d2efa4	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
acb25911-0bef-4c7e-8bd5-f7a95d791678	\N	Subprefecto Provincial de Talara	c33adce2-4b92-4708-84fe-24c8950664a7	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
00e8cd92-1410-49b7-bc56-2dc49f2197e6	\N	pesquero, exige sustento científico actualizado	35232850-b7e3-4df6-9bf6-4ece64427447	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
fa0603b7-f5a0-45e7-8ff0-c3785f61879d	\N	Propaganda y Prensa	aa65de97-936a-4669-8083-8ba5db532722	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
2c5f2a64-1306-48a7-9ec5-9f0969f37681	\N	ANADARKO	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ANADARKO	\N	14
3592026d-12b1-4216-be2a-2e81ac88425f	\N	Asociaciones de productores de concha de abanico de Sechura	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	20
bea1cd8f-4faa-4ab0-95bf-a8a282b680a1	\N	Armadores y Pescadores ASPARPUC	c67fd97a-5261-448b-bf68-516dfde6c05e	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	15
aabf04c2-5e2e-4e11-919a-e612342fb412	\N	Sindicato Único de Pescadores de Nuevas Embarcaciones del Perú	1c48627c-a7fe-4f4e-ac12-b4402813b134	\N	\N	\N	\N	\N	\N	\N	\N	\N	3	\N	\N	\N	\N	\N	SUPNEP	\N	15
52d87d10-ebf2-44e4-9e45-3c87aa818524	\N	Def PA	b5da56fa-5831-4568-9816-cec4d3487feb	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
71a5ccf5-5dff-411f-abe5-80dde4f29cd2	\N	Piscicultor	35473763-0644-4917-a577-30b348ab9628	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	PISCICULTOR	\N	\N
250b9e60-16e7-4295-b31f-be66fb2df452	\N	ANEPAP	6e54c04c-e763-4584-bf54-441bd1df2e20	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ANEPAP	\N	\N
b2a5674f-1595-401b-9246-189ab53f02ea	\N	minera Oro Negro	161537d6-0635-45ed-804c-0140c0dad41d	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
f0c5387c-cefb-4d61-bc57-f4131abd3274	\N	ASARMAT	b459440a-4d2b-4660-84e0-ec83bfa06552	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ASARMAT	\N	\N
69356563-e5e3-4232-9e02-041374ccd869	\N	PCM-SGSD Áncash	16b4f0af-4530-4fca-96ce-d1ef7576b49a	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
690da846-003a-48f0-9038-48cf32eeac5f	\N	FOSPIBAY	cac1de92-7864-4c53-a07a-bb01f8d3c3a6	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	FOSPIBAY	\N	\N
4f28c002-0040-4c1d-8ece-7bd5f335dbe3	\N	Dinámica	d0dde809-bd58-436c-b887-af651217ff76	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
d1f4a5b2-f8b8-4313-81e1-b2b1a38182bd	\N	Asociación Gamarra Emprende	ecd2103a-8a0a-4ad4-b5fa-1ec3593cfd8b	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
55b36124-0790-4a29-92c2-1d3fe9334588	\N	MUP	e179b4c6-5502-40a6-9318-af646ea2a4f1	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
5fb915e7-a5f8-40b1-800f-68d6040853ca	\N	Asociación de Empresas Industriales de Lima Norte	6c0b67f5-4f07-490a-83e1-69fad041d89b	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
4fb00cef-012f-4c2a-8c5d-4402fcb0365e	\N	Asoc. de Armadores y Pescadores de Boliche Artesanales	71305b62-f899-4529-9d60-51ba7b074787	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	\N
060ce2e9-a21f-4081-9d8d-de8930ac65b5	\N	Armadores de la Industria	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
3022b264-782d-470c-8947-41aba0dee412	\N	SPAEMIM	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
4eaf667c-8e5f-41bb-9011-a033d2fdb620	\N	OSPAS del litoral nacional	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
3e9bbde0-0ecd-4e54-b06e-06a8d7a44895	\N	ASOCIACION DEL GREMIO DE PESCADORES ARTESANALES DEL DISTRITO DE MANCORA	14fcb8ca-737c-45c1-9d63-0b3ea995f835	104	\N	\N	\N	\N	\N	\N	MANCORA	2001-06-04	1	11023415	0	0	\N	\N	\N	\N	20
33a3bb74-1ced-4915-ad18-6d126666c797	\N	OSPAS de San José	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	14
4753c4b7-d83c-4f1e-9b12-a7f892c2c76f	\N	Comunidads campesinas de la margen derecha del Río Yuracyacu.	c90bf930-1833-4486-a2bb-b67816493930	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	12
87704ae8-a75d-4819-9bf5-494f45b34bbb	\N	OSPAS del litoral sur	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	11
8e4c1ca2-8c39-456f-87c1-47ef531f36ea	\N	OSPA de los Organos	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	20
c914d82f-8179-4025-8159-8ec7ca8764a6	\N	Pobladores del distrito de Mi Perú	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	7
443f3f0e-d33c-419b-91de-f9fc8026181c	\N	SEPA	314c5a04-66e7-4a09-b7e5-4cc2149445e0	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	SEPA	\N	\N
ffe3f99e-5062-409a-8c37-2d30dc2bd157	\N	OSPAS de la zona	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
b0fd885f-bb66-409a-b57c-46aa4f53fb36	\N	OSPAs de Tumbes	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N
c5abd175-cee5-41b7-816c-b721e41a02d7	\N	GREMIO DE PESCADORES ARTESANALES PUERTO SAN PEDRO TALARA	14fcb8ca-737c-45c1-9d63-0b3ea995f835	354	\N	\N	\N	\N	\N	\N	AV. C-11 TALARA	1951-03-15	1	11019955	354	0	https://lh3.googleusercontent.com/d/1ThPZ7qV0eQTy9hd_1OFIxsOtY9-Lm9a6	\N	GREMIO DE TALARA	\N	20
2c5a299a-f57d-4555-9b40-0a8c77dae872	\N	ASUPAPS	947c50fa-9bc4-43d5-8afc-ddb41db5a95e	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	ASUPAPS	\N	20
cdcbe0cc-41bf-423d-932c-d657087ad3ac	\N	Asociación de Armadores de Pesca Artesanal del Sur	0a76fa59-1852-4d1a-a4b2-1e8bccaa8da0	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	18
9ea25b8c-0b3f-4325-a0d8-b235687afc58	\N	Cooperativa Pesquera de Armadores de Altura Parachique	ba1cb1d4-d529-457a-b0aa-b540b97633b3	\N	\N	\N	\N	\N	\N	\N	Calle José Olaya N° 133, Parachique, Sechura, Piura.	2024-02-27	4	\N	\N	\N	https://lh3.googleusercontent.com/d/19rOUaqGY8A9glQY4REd-dEPo3wpcTZ-b	\N	\N	\N	20
6813ea8b-7a42-4a4d-870e-8266758e91f3	\N	Edgar H.O. Jimenez Caipa	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	4
e5deb401-be07-4164-ac75-1adc85b64218	\N	Federación de Integración y Unificación de los Pescadores Artesanales del Perú	39926229-df43-442b-892b-540b3b61a35d	\N	\N	\N	\N	\N	\N	\N	\N	\N	2	\N	\N	\N	\N	\N	FIUPAP	\N	11
c6b44b96-d9cc-4fdd-884f-cb8148385fa7	\N	FREDEMYPE	b827b065-42bb-4cea-90b6-a3f785194363	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	FREDEMYPE	\N	15
7c48f068-0cd6-4bac-85bc-c95a633cf905	\N	un sindicato industrial de Chimbote. Posición moderada; prioriza la atención a los trabajadores afectados por el fenómeno de El Niño antes que promover un cambio ministerial	adad0530-c636-4f69-971d-5f7716d1bd40	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	2
00002e1b-a1cf-4822-9473-2d405fe41bad	20484268836	ASOCIACION DE ESPECIALISTAS EN PESCA ARTESANAL Y MARICULTURA JOSE OLAYA BALANDRA LA BOCANA PARACHIQUE	b219f21a-e5b5-4413-a8a4-d8297a23d896	12	\N	\N	\N	\N	\N	\N	AYALA DE DIOS 109 - LA BOCANA / CALLE COLON S/N LA BOCANA - PIURA, SECHURA	2004-09-27	1	11020760	0	0	\N	\N	\N	\N	20
aebc8dd9-cf60-4504-a361-c4166ac0891d	\N	ASOCIACION DE PESCADORES ARTESANALES DE LA CALETA DE YACILA	0259fc50-2354-4225-b2a4-31a2ff1f4db0	46	\N	\N	\N	\N	\N	\N	CALETA YACILA S/N, PAITA	2002-01-23	1	11006513	46	0	\N	\N	\N	\N	20
d14fb187-2f8d-48b9-9a09-4a0f5bfa7e7a	\N	SINDICATO UNICO DE PESCADORES DEL PUERTO DE PAITA	3ac3133e-ad1b-439f-99cf-992a0de2c089	235	\N	\N	\N	\N	\N	\N	PAITA	1908-09-26	1	\N	235	0	\N	\N	\N	\N	20
28774c6d-1684-46e7-9ee8-dffdfad1f76a	\N	ASOCIACION DE ARMADORES DE CONSUMO HUMANO DIRECTO - PAITA	75e997bd-8cb8-42c5-8780-7f721b5cc041	63	\N	\N	\N	\N	\N	\N	ISABEL BARRETO MZ G LT 11 PRIMERA ETAPA	2009-07-02	1	11086666	0	63	https://lh3.googleusercontent.com/d/1otdOsJLukOF6QG2UWqW5-jklh8y0-L6C	\N	AAARCUDIPA	\N	20
e06cc224-2b05-4e23-bf47-c9674a5b9375	\N	ASOCIACION DE ARMADORES ARTESANALES YACILA	0259fc50-2354-4225-b2a4-31a2ff1f4db0	54	\N	\N	\N	\N	\N	\N	AV. NAZARIO QUEREVALU G-14 FRENTE AL MUELLE	2013-07-27	1	11104220	0	53	\N	\N	\N	\N	20
906667e1-e75b-4ae6-8874-b22cdabc09ef	\N	ASOCIACION DE ARMADORES PESQUEROS ARTESANALES MAR DE PAITA	2881fc96-8f61-4961-8492-f1395fb68c2b	58	\N	\N	\N	\N	\N	\N	JR. BOLIVAR N° 151 PAITA	2016-09-20	1	11170355	0	58	https://lh3.googleusercontent.com/d/10u6HI8Dc4vDWghTY9SV3NP3XiOM8RgD2	Es una organización gremial clave en el norte del Perú que agrupa y representa a los propietarios de embarcaciones pesqueras artesanales de la provincia de Paita. Su misión institucional se centra en la defensa de los derechos de los pescadores tradicionales, la formalización de la flota y la promoción de prácticas de pesca responsable, con un fuerte enfoque en la extracción de recursos estratégicos como el calamar gigante (pota).	APAMARPA PAITA	\N	20
799e9f3b-88d9-4203-b82f-114766981954	20409484221	ASOCIACION DE ARMADORES PESQUEROS ARTESANALES CONTRALMIRANTE VILLAR ZORRITOS TUMBES	5c17464c-df0a-451b-89a5-79df37bf7af2	23	\N	\N	\N	\N	\N	\N	CALLE ICA 471 MISMA RECTA DE PARADERO	2004-05-22	1	11004145	1	22	\N	\N	\N	\N	24
44b6e0e1-ac62-4c97-a38b-c05b53ada190	\N	ASOCIACION DE PESCADORES ARTESANALES ACUICULTORES DE LA CALETA DE CONSTANTE JEHOVA ES MI GUIA	e3a68a0a-6f08-4859-8f0d-b72880fe77c0	4	\N	\N	\N	\N	\N	\N	CALETA CONSTANTE S/N	2007-01-25	1	11098620	4	0	\N	\N	\N	\N	20
ec125e29-cc90-41c4-8ca7-2ecba0583b45	20613611577	ASOCIACION DE PESCADORES ACUICULTORES Y MARICULTORES ARTESANALES DE PAITA	6f4bb816-fdb3-4974-89a8-ab9da9204b15	10	\N	\N	\N	\N	\N	\N	ATAHUALPA 219	2024-12-16	1	11302621	10	0	\N	\N	\N	\N	20
68e4d895-efb6-4323-996b-ce1b0538451e	\N	ASOCIACION DE PESCADORES DE CALAMAR GIGANTE DE LA PROVINCIA DE PAITA	128560cd-c588-4281-859d-93efc2fea02c	10	\N	\N	\N	\N	\N	\N	JR. JUNIN 155 PAITA PIURA	2014-05-15	\N	11135391	0	0	https://lh3.googleusercontent.com/d/15lOTAiZKvf-034rnjpwhSfKcPORxRdzN	\N	\N	\N	20
0c8a866a-36b0-460f-b7de-83f45fc255ce	\N	ASOCIACION DE PROPIETARIOS Y PESCADORES ARTESANALES BASE VICE-SECHURA	3f753a0e-9be2-4d9a-b03b-7add5a9d148a	77	\N	\N	\N	\N	\N	\N	Cal. los Geranios Mz. M Lote 13 a.H. Nuevo San Martin	2025-11-11	1	\N	77	0	https://lh3.googleusercontent.com/d/1GfA5eOHQ_BiaWPapSwP-sJNHk8EKsO98	\N	APROPESAV	\N	20
febefdb7-8aad-42bd-9e24-0ff1948d998d	\N	ASOCIACION DE PESCADORES, EXTRACTORES Y ACUACULTORES ARTESANALES SAN PEDRO Y SAN PABLO DE VICE	e5310bc5-22ab-4c1f-afde-6f24b95b1625	14	\N	\N	\N	\N	\N	\N	AV. MIGUEL F. CERRO S/N - VICE	2005-09-09	1	11035356	0	0	\N	\N	\N	\N	20
b1e3ed2d-3664-4758-88f3-fdeba543c3fd	\N	GREMIO DE PESCADORES ARTESANALES DEL CENTRO POBLADO DE LA TORTUGA REGION PIURA	06c9a3ab-5ec2-4edf-beed-abea7bee0b6a	7	\N	\N	\N	\N	\N	\N	CALLE SUCRE S/N LA TORTUGA	2011-11-23	1	11106698	4	0	\N	\N	\N	\N	20
88c2da22-ad18-44a2-b627-0e2a9c24e90d	\N	GREMIO DE PESCADORES ARTESANALES DE LA CALETA DE CABO BLANCO	7d6f4ea6-aab0-4723-952e-67f132f67ba1	250	\N	\N	\N	\N	\N	\N	CALLE PRINCIPAL S/N. - CABO BLANCO	1989-06-29	\N	115579	250	0	https://lh3.googleusercontent.com/d/156F1Rmc1zWBvN5SeJcdFiny2AUjEonbr	\N	\N	\N	20
7ee78026-2502-4dc0-a2d3-97f581fd4e71	\N	GREMIO DE PESCADORES ARTESANALES SAN PEDRO - DISTRITO LOS ORGANOS	2d320de9-24b6-4809-a576-cd22bb351792	170	\N	\N	\N	\N	\N	\N	DPA LOS ORGANOS: PLAYA SAN PEDRO S/N LOS ORGANOS	1950-01-01	\N	11020006	170	0	https://lh3.googleusercontent.com/d/1XJ79o2VAWbdieXxyIBNNtxTHfrFCtsbL	\N	\N	\N	20
c6f24914-5b96-4b73-9a81-8f96eb68fcb3	20530100830	GREMIO DE PESCADORES ARTESANALES DE LA CALETA DE PARACHIQUE	ba39625f-f813-4cd9-a2a5-a18d475e8c6d	79	\N	\N	\N	\N	\N	\N	PARACHIQUE	1988-05-02	1	2050915	79	0	\N	\N	\N	\N	20
6ec75eaf-7466-450d-b44c-eb9012b8b017	\N	AAARCUDIPA	75e997bd-8cb8-42c5-8780-7f721b5cc041	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	AAARCUDIPA	\N	20
cfd17aa4-8532-4109-9474-5964c1998982	\N	AMPA Paita	3f604cc8-7aa2-4714-8d47-63227d353136	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
75fc8925-788e-4323-8713-e9775a01dcae	\N	AMPA Pto Nuevo	c5803a20-ce5b-4ca9-a6a0-735069407440	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	AMPA Pto Nuevo	\N	20
d4d43c75-64f2-4578-bd2a-d91593ed757d	\N	APAPAC	a56575db-ab09-4b6c-bb19-e3d7958ad491	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
af19d388-0c48-4354-8172-3d04b8bb1f18	\N	APERPARH-ATICO (Asociación Propietarios de Embarcaciones Pesqueras Artesanales Extractoras de Recursos Hidrobiológicos del Puerto de Ático)	5dcc04fa-79eb-40c2-95f5-9c9aadd95295	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	4
98a3b5eb-bf52-4a04-8a6c-db1e57d26258	\N	ASEI LIMA NORTE	8244a69d-688d-41eb-9c86-64c1b6c8f2e8	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
22a31936-5550-4ae9-bd13-0627291c0cb8	\N	ASPARM (Asociación de pescadores procesadores y armadores artesanales mollendo matarani)	f398898d-95db-46e1-a899-306d92b24b00	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	4
b22d684f-f805-4eb9-98f6-0674d09e7773	\N	Asoc. Armadores Artesanales Consumo Humano del Sur	485a1f34-851a-40a3-b9f6-2376c63771a9	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	23
ef6626a7-1b50-4bbe-ae12-dc1199f70aa9	\N	Asociación Gremio de Pescadores Artesanales y Productivos San Cristo - Bernal	53e3ad7e-1530-41a4-873a-188398da2480	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	20
adf7542d-4707-4cbf-beaa-7c3fe2df9b52	\N	Asociacion de Pequeñas Empresas Industriales	5757b313-ecf0-4819-9b7a-64da24c844ab	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
e153597d-f2a3-4b5d-ae75-6e17f20b5039	\N	Asociacion de armadores del sur de pesca artesanal de cerco	060a2536-dc99-423d-965c-474d27e3c160	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	18
73e7cda2-23a2-40b6-8f46-f0ca609c740b	\N	Asociación Anchovy Tortuga	5d80803c-58f6-4458-a3b7-96335bc37b45	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
71998830-5b74-482d-b53b-d8bea4d20b85	\N	Asociación Frente de Defensa de Pescadores Artesanales de la Unión Bajo Piura.	b7b272a8-f63c-41a9-b2f7-16032ab964b9	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
89519c00-c155-40d3-adc9-785627bdf42d	\N	Asociación Gremio de Pucusana	b67f9087-94c5-47e9-b646-3b10061141b4	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	15
724507a3-6c0e-44ec-8501-77fa8f4fe8cd	\N	Asociación Multisectorial de Industrias del Perú	76dc5934-926a-48fb-a3ea-da06588bfff3	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
75382e6f-9b6e-48e1-9a83-fa40900381d5	\N	Asociación Nacional de Armadores Pesqueros	fa484b99-799f-48da-946b-d0239f9f4fdc	\N	\N	\N	\N	\N	\N	\N	\N	1993-07-24	\N	\N	\N	\N	https://lh3.googleusercontent.com/d/1_VR7SwzUHEeo9mM1pNZwLRjSL4Ln1636	\N	\N	\N	20
3c3f4ab7-71ed-4049-98c8-7dd287f95374	\N	Asociación Nacional de Armadores Pesqueros de la Ley N.° 26920	ee61f9e2-8e35-4840-b002-2644ee7a21f4	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
14641b9e-c6ac-4556-8d25-11a921a1bddf	\N	Asociación de MYPEs y PYMEs Industriales del Perú	3358595c-9a49-4de1-a4e0-f45930835576	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
785e4b70-0764-45fd-b7c1-d46fb93bef29	\N	Asociación Peruana Unidos para el Desarrollo Textil	2b386183-7a3f-47e9-9147-b630c7162409	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
9f347764-3ab1-4f86-9ace-15909d4d565b	\N	Asociación Peruana de Acuicultura y Pesca	0d146e76-2995-4f25-9a39-90783370e560	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
13a21503-e0ff-4ada-b2e7-5ab29768c67b	\N	Asociación Peruana de Industriales Confeccionistas	2ba5b432-52b7-4e49-b8ab-efe6bf7f471f	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
c1abe465-05f9-45f7-964b-7057cac9e952	\N	Asociación Regional Unión de Pescadores Artesanales y Conexos del Callao	04ab2775-1e00-4ad3-90f4-1dd834306efe	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	7
de9201fa-23f3-42ff-aefa-d10a1c3fbdb3	\N	Asociación Regional de Armadores Extractores de Mariscos y Maricultores del Callao	05b9af9b-9e56-4364-b767-34e6046f07d8	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	7
3f9c3ec9-2fa5-48ae-9e9e-48ccbfd51cbf	\N	ASPADSMA	6883a66a-181a-41ca-b8b2-21c848377fe4	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	11
77ef4d20-8c91-43e5-bee9-8693c678dc16	\N	Asociación Sociedad Marítima Unión de Pescadores	6601a210-8a87-4d53-8f5c-43fcfa045f76	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	14
300742a1-d9c1-4a9c-a707-0a520802411c	\N	Asociación de Armadores Pesqueros	9f9b71a9-935a-4e92-9098-80c65fd218ec	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
4bab9459-10a5-4f9d-bc4a-494c422cdeb7	\N	Asociación de Armadores Pesqueros de Consumo Humano Indirecto - Base Becará - Sechura	40c4ad42-5002-4cc2-b4cd-c4d4b00ce617	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
de268e63-00ae-4a3f-9f7a-0472259f4533	\N	Asociación de Armadores y Pescadores Artesanales Poteros Unidos San José	75103b3a-8fb0-4cf9-9bc0-538478901595	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	11543621	\N	\N	https://lh3.googleusercontent.com/d/1fqdyaP0VbX7KIcdLuYBkdp8SzLHm7q26	\N	\N	\N	20
e81a6511-b226-4ab3-962c-a903508f11d6	\N	Asociación de Armadores y Pescadores de Yacila	0259fc50-2354-4225-b2a4-31a2ff1f4db0	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
80a7dbca-7eac-4741-a909-20e9ef04820d	\N	Asociación de Armadores, Buzos y Pescadores Artesanales de Caleta Grau	5f72a9df-84ff-4d3f-aa3c-77aebf0586cb	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	24
1dbb6277-ee08-44bc-a2b9-e04fd46264e5	\N	Asociación de Bolichitos Motores Fuera de Borda de San Andrés	0cd81576-6939-46ce-89bc-7ee5d7b6f993	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	11
02458aa4-d02f-4e32-bd0b-befa85c6f848	\N	Asociación de Bolichitos Pescadores Unidos de San Andrés	48c44909-bd10-40fa-80c6-a9d666e6ce4b	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	11
4bb8bef7-cf96-4caa-b13a-7eab8279c9f6	\N	Asociación de Bolichitos Puerto Ilo	cb90ddad-66e8-414e-aa2d-572bc3ddb9a0	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	18
1d1a0168-c483-4486-8ecd-edf5c79a34a1	\N	Asociación de Desarrollo y Defensoría la MYPE	b3d3b669-2fbc-4f56-9cab-46fae6926cae	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	4
65e1a470-02a1-4029-85a9-cb1205b5334c	\N	Asociación de Empresarios Industriales de Lima norte	a2cd257f-9925-4ee1-8828-6979a42e8ed7	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
f4c84f57-ffce-4e89-9439-fac7ac10035a	\N	Asociación de MYPEs de Lima Norte	8d3fb34c-b5c8-4f7d-b111-be4d81200498	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
e6e369dd-02fe-4598-8397-4393d81e2ffa	\N	Asociación de Micro y Pequeñas Empresas de Mujeres	1e9de866-f80e-4070-9936-a1c016f7524b	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
ad491cec-c656-417d-b84d-200a9e65ae40	\N	Asociación de Pescadores Artesanales de la Caleta Grau	f2154177-d404-4012-9983-64f767f8190e	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	24
0d750576-d1f9-47f1-b04f-3ba2c78b9eda	\N	Asociación de Pescadores Comercializadores de Pescado Para Consumo Humano Directo	e170b769-9d8b-4dbc-9616-f3cd5a145721	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	24
69c23e48-cc0b-43fc-94a9-7c61fb0b0937	\N	Asociación de Pescadores Cortineros de Pisco	7965883f-b098-46c3-868d-20a879d78621	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	Asociación de Pescadores Cortineros de Pisco	\N	11
ed536831-84dc-463c-83b5-6e2c36e73a27	\N	Asociación de Pescadores y Armadores Artesanales Adonay La Tortuga	392b02cf-8ffc-4f1d-8cef-49f67944c2fb	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
b9a014b2-dd06-43be-9cfe-251995c8c494	\N	Asociación de Pescadores y Armadores Artesanales Miguel Grau - Puerto Nuevo - Paita	351f437c-9fe3-4d2e-9146-9c0298a051a8	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
7cd27ce7-8bed-45cb-9914-4f3d7ad17d7a	\N	Asociación de Pescadores y Trabajadores Artesanales "Abelardo Pingo Campos"	2f15db9d-3f8b-402b-b3d5-b06abcc44ba4	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	24
9415b3b3-bf23-45ae-b6a0-95c77bb81900	\N	Asociación de Propietarios de Embarcaciones Pesqueras Artesanales	30668bda-fae3-4ccd-8591-d1892bdabf13	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	7
a8ecd915-2faf-4927-b19a-dac11160ce63	\N	Asociación de Proveedores de Productos Hidrobiológicos del Puerto de Paita	fe06d9ad-bd8f-4598-998c-463a61fce693	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
12845589-c961-4ba6-b086-5761e6ec522c	\N	Asociación por el Progreso Defensa y Bienestar del Barrio San Sebastián, Distrito La Unión	7621df1e-b5e0-4020-92da-85300775f6b0	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
2ae65f1e-eb4d-4966-8228-e30cce2973e3	\N	Comisión Multisectorial de Defensa de la Bahía de Sechura.	ab18c168-05b8-4653-bab4-4b8267e8b5f1	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
ca1d33f7-a096-4173-b90a-ac3a2daedf32	\N	Comité de Altura de Motor Centro	dea1668e-81a0-45c5-8330-1caf4eda26bb	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	4
f86b14e9-7786-4f2c-945e-b9c2bee09864	\N	Comité de Gestión para la Pesca y Acuicultura de la Provincia de Sechura	73dfb1fb-492c-4d8f-9f48-f8c04d8f94ce	\N	\N	\N	\N	\N	\N	\N	\N	\N	2	\N	\N	\N	\N	\N	\N	\N	20
69a0146e-4013-4853-9c64-da83b20ebd9d	\N	Confecciones e Innovación Textiles del Cono Norte y Gamarra Perú	bd3f9d33-0c6e-4609-8093-22725a12a84e	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
777b1867-3671-430a-aa7d-a80853a45aea	\N	Confederación Nacional de Industriales Gráficos de MYPE del Perú	ae333047-541e-40d7-92cd-ef554727bea7	\N	\N	\N	\N	\N	\N	\N	\N	\N	2	\N	\N	\N	\N	\N	\N	\N	23
1f4c801c-cbaa-4b4f-a6bd-326a4bc8f704	\N	Cooperativa Pesquera Jehová es mi Pastor Nada me Faltará La Tortuga Paita	06c9a3ab-5ec2-4edf-beed-abea7bee0b6a	\N	\N	\N	\N	\N	\N	\N	Mza. D3 Lote. 002 C.P. Cpmen. la Tortuga	\N	\N	\N	\N	\N	https://lh3.googleusercontent.com/d/1qVpzGGz9YGH4zqS3NwCZumfMzeSXC34X	\N	\N	\N	20
1b325b4a-9523-44a4-822c-ecc4bcbcfce9	\N	Cooperativa Pesquera San José Ltda	33279839-409a-4bdf-9521-20d104da01a4	\N	\N	\N	\N	\N	\N	\N	\N	\N	4	\N	\N	\N	\N	\N	\N	\N	20
a7d16e00-6bd3-4e25-88e1-6d46accfeac6	\N	Cámara Peruana del Cuero, Calzado y Afines	f6204944-51d3-4e6e-b715-08913159cd4d	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
341ae539-fe86-4f6a-8944-0b01f79605bb	\N	Cámara de Calzado y afines a La Libertad	21f4cb93-17f9-4c23-a545-c4753be5f1b4	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	13
25edc73b-f1ed-4ed8-97ea-aa3e805c0be8	\N	Elamar Perú	17679f97-0e44-45d3-8b37-2ea7d27a2212	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	20
602029f4-23e5-42a3-be6a-9685138720f8	\N	Federación Macrosur	864b07dc-86e1-4771-a14a-0643bffd3764	\N	\N	\N	\N	\N	\N	\N	\N	\N	2	\N	\N	\N	\N	\N	\N	\N	4
e0245e72-afc7-496a-9e71-77b4c02c19cb	\N	Gremio de Mypes Confecciones del Peru	0bcf5fa1-20fb-4c4b-8067-32a3584d1387	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	\N	\N	15
97df8948-db11-484b-a375-03e0d961538f	\N	Mypes Unidas del Perú	de4cf013-3951-415b-b60d-d82bea8dfd52	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
4a1881cf-3d53-4d7d-9d76-2bea18facbe1	\N	ONG WE CAN BE HEROES ON THE WORLD ASOCIACION CIVIL	a8e69b16-5347-43f8-b2f2-00c1585076a5	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
81b8e418-6d54-40f4-bbc1-25b4b1ecf158	\N	OSPA Mancora	5d78b5a4-7fad-41a8-9c2f-56e2604bd1e0	\N	\N	\N	\N	\N	\N	\N	\N	\N	5	\N	\N	\N	\N	\N	OSPA Mancora	\N	20
594f6b57-699c-4603-b560-908ae0885989	\N	Asociación de Armadores y Pescadores de San José	4e608803-47fd-452f-8310-e48f376df324	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	ASARPAR	\N	14
de0f5af3-c4e9-46eb-8a19-6562a39f3b69	\N	Red Nacional de Industrias Manufactureras	442ac956-20c2-4516-ad13-e3e1f6d0ec24	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	\N	\N	15
80bdf4ee-568a-478e-a51a-5370e0155eda	\N	SINDICATO DE PESCADORES DEL PUERTO DE CHIMBOTE JOSE OLAYA BALANDRA	70e44c93-eac1-4dd2-bf94-e1c41a3a7cba	\N	\N	\N	\N	\N	\N	\N	Jr. Saenz Peña Mza. 37 Lote. 14	\N	\N	\N	\N	\N	https://lh3.googleusercontent.com/d/1AhOH-7iNTByOLKCISuns5851BdmZrrl9	\N	\N	\N	2
32a9793a-6464-4e6b-b634-25f1f87a3bd5	\N	Sociedad Nacional de Pesca Artesanal del Perú	d371b999-4d16-4aca-9b8c-eeeb2f7c5039	\N	\N	\N	\N	\N	\N	\N	\N	\N	2	\N	\N	\N	https://lh3.googleusercontent.com/d/1fcznyJrjg6-Gq_bUvJOCNeaL1nJhlnYf	\N	SONAPESCAL	\N	20
8d3e019d-6df9-4cd4-a862-594610d8567f	\N	Sindicato de Pescadores Artesanales y Extractores de Mariscos Islay – Matarani SPAEMIM	2607f6a9-cf2a-454e-837d-b4293839455d	\N	\N	\N	\N	\N	\N	\N	\N	\N	3	\N	\N	\N	\N	\N	SPAEMIM	\N	4
f585bd09-97f2-4cd4-a51e-f96063f48227	\N	Sindicato de Pescadores de Calamar Gigante y Pesca de Altura del Puerto de Paita	b86bc4f6-e92e-432d-abec-6a72a6c34d95	\N	\N	\N	\N	\N	\N	\N	\N	\N	3	\N	\N	\N	\N	\N	\N	\N	20
40002f8a-215a-4c09-81ac-fd0bd2a93274	\N	Sindicato Único de Motoristas Oficiales del Sector Pesquero del Perú	aacbef3c-a111-4f90-a64b-f1a910c2cebc	\N	\N	\N	\N	\N	\N	\N	\N	\N	3	\N	\N	\N	\N	\N	\N	\N	2
785f7421-59f2-43fc-a442-f59a35e61956	\N	Sindicato Único de Pescadores Artesanales Buzos Civiles del Puerto de Ilo SUPABCPI	e01b754d-9d91-47e9-b4dc-2e33e34eb0f9	\N	\N	\N	\N	\N	\N	\N	\N	\N	3	\N	\N	\N	\N	\N	SUPABCPI	\N	18
1a1ece0c-4d19-45c5-91fb-02eae6becbd5	\N	Gremio de pescadores artesanales San Lucas de Colan	\N	\N	\N	\N	\N	\N	\N	\N	Jr. San Pedro Nro. 122, C.P.M. San Lucas de Colán, Paita, Piura.	1996-06-24	1	11072806	\N	\N	https://lh3.googleusercontent.com/d/1Uz-bLcfPD7JePWZl2CJbMMWUsNVyx6XO	\N	GPSLC	\N	20
ace909c7-f8c1-4d7d-9e78-71d4a30d5646	\N	Asociación de Productores y Exportadores Pesqueros del Sur	f20c2fa2-76b7-48ec-8bd2-329357cd6c22	\N	\N	\N	\N	\N	\N	\N	\N	\N	1	\N	\N	\N	\N	\N	APROEXSUR	\N	23
\.


--
-- Name: entidades entidades_pkey; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.entidades
    ADD CONSTRAINT entidades_pkey PRIMARY KEY (id);


--
-- Name: entidades entidades_siglas_key; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.entidades
    ADD CONSTRAINT entidades_siglas_key UNIQUE (siglas);


--
-- Name: organizaciones organizaciones_pkey; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organizaciones
    ADD CONSTRAINT organizaciones_pkey PRIMARY KEY (actor_uid);


--
-- Name: organizaciones organizaciones_ruc_key; Type: CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organizaciones
    ADD CONSTRAINT organizaciones_ruc_key UNIQUE (ruc);


--
-- Name: entidades_codigo_legado_key; Type: INDEX; Schema: core; Owner: -
--

CREATE UNIQUE INDEX entidades_codigo_legado_key ON core.entidades USING btree (codigo_legado) WHERE (codigo_legado IS NOT NULL);


--
-- Name: ix_organizaciones_representante_uid; Type: INDEX; Schema: core; Owner: -
--

CREATE INDEX ix_organizaciones_representante_uid ON core.organizaciones USING btree (representante_uid);


--
-- Name: organizaciones organizaciones_actor_uid_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organizaciones
    ADD CONSTRAINT organizaciones_actor_uid_fkey FOREIGN KEY (actor_uid) REFERENCES core.actores(actor_uid) ON DELETE CASCADE;


--
-- Name: organizaciones organizaciones_region_id_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organizaciones
    ADD CONSTRAINT organizaciones_region_id_fkey FOREIGN KEY (region_id) REFERENCES core.regiones(id);


--
-- Name: organizaciones organizaciones_representante_uid_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organizaciones
    ADD CONSTRAINT organizaciones_representante_uid_fkey FOREIGN KEY (representante_uid) REFERENCES core.actores(actor_uid);


--
-- Name: organizaciones organizaciones_tipo_organizacion_id_fkey; Type: FK CONSTRAINT; Schema: core; Owner: -
--

ALTER TABLE ONLY core.organizaciones
    ADD CONSTRAINT organizaciones_tipo_organizacion_id_fkey FOREIGN KEY (tipo_organizacion_id) REFERENCES core.cat_tipos_organizacion(id);


--
-- Name: organizaciones; Type: ROW SECURITY; Schema: core; Owner: -
--

ALTER TABLE core.organizaciones ENABLE ROW LEVEL SECURITY;

--
-- Name: organizaciones p_clasificacion; Type: POLICY; Schema: core; Owner: -
--

CREATE POLICY p_clasificacion ON core.organizaciones FOR SELECT USING ((EXISTS ( SELECT 1
   FROM core.actores hp
  WHERE ((hp.actor_uid = organizaciones.actor_uid) AND (hp.nivel_clasificacion <= core.clasificacion_max())))));


--
-- Name: organizaciones p_delete; Type: POLICY; Schema: core; Owner: -
--

CREATE POLICY p_delete ON core.organizaciones FOR DELETE USING (((core.clasificacion_max() >= 3) AND (EXISTS ( SELECT 1
   FROM core.actores hp
  WHERE ((hp.actor_uid = organizaciones.actor_uid) AND (hp.nivel_clasificacion <= core.clasificacion_max()))))));


--
-- Name: organizaciones p_insert; Type: POLICY; Schema: core; Owner: -
--

CREATE POLICY p_insert ON core.organizaciones FOR INSERT WITH CHECK (((core.clasificacion_max() >= 2) AND (EXISTS ( SELECT 1
   FROM core.actores hp
  WHERE ((hp.actor_uid = organizaciones.actor_uid) AND (hp.nivel_clasificacion <= core.clasificacion_max()))))));


--
-- Name: organizaciones p_update; Type: POLICY; Schema: core; Owner: -
--

CREATE POLICY p_update ON core.organizaciones FOR UPDATE USING (((core.clasificacion_max() >= 2) AND (EXISTS ( SELECT 1
   FROM core.actores hp
  WHERE ((hp.actor_uid = organizaciones.actor_uid) AND (hp.nivel_clasificacion <= core.clasificacion_max())))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM core.actores hp
  WHERE ((hp.actor_uid = organizaciones.actor_uid) AND (hp.nivel_clasificacion <= core.clasificacion_max())))));


--
-- Name: organizaciones r_rol_delete; Type: POLICY; Schema: core; Owner: -
--

CREATE POLICY r_rol_delete ON core.organizaciones AS RESTRICTIVE FOR DELETE USING (core.puede_eliminar());


--
-- Name: organizaciones r_rol_insert; Type: POLICY; Schema: core; Owner: -
--

CREATE POLICY r_rol_insert ON core.organizaciones AS RESTRICTIVE FOR INSERT WITH CHECK (core.puede_crear());


--
-- Name: organizaciones r_rol_update; Type: POLICY; Schema: core; Owner: -
--

CREATE POLICY r_rol_update ON core.organizaciones AS RESTRICTIVE FOR UPDATE USING (core.puede_editar()) WITH CHECK (core.puede_editar());


--
-- PostgreSQL database dump complete
--

\unrestrict ypZb0RsJlLQ0rhKl9pKwWuDuEfa9EShDnz216G3n3JN6lddYlbp3AElPD0OfdcT

