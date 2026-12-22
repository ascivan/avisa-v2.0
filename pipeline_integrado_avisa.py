#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
AVISA · Pipeline integrado de limpieza, validación HITL, resolución de entidades,
arquitectura campeona, evaluación de algoritmos y generación Gold (fases 0 a 7).

Integra:
  - 0_4.py: limpieza y validación HITL (fases 0-4) + Gold (fases 5-7).
  - evaluar_algoritmos.py: benchmarks A1, A2, B1 + diagnóstico DNI + OCR Viterbi.
  - arquitectura_campeona.py: resolución colectiva Track A <-> Track B.
  - pipeline_gold_fases_5_a_7_integrado.py: Gold fases 5-7 + PostgreSQL + Excel.

Script puro: se ejecuta de principio a fin sin función main.
"""

from __future__ import annotations
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from pathlib import Path
from typing import Dict, List, Set, Tuple
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import time
from scipy.optimize import Bounds, LinearConstraint, linear_sum_assignment, milp
from scipy.sparse import csc_matrix
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
import os
import warnings
from typing import Dict, List, Optional, Set, Tuple
import openpyxl
from openpyxl.chart import BarChart, Reference
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from scipy.optimize import linear_sum_assignment

warnings.filterwarnings("ignore")

LITERAL_NULLS = {'.', 'ninguno', 'na', 'undefined', '--', 's/n', 'null', 'none', '-', '---', 'n/a', 'nan', 'sin dato'}

DUMMY_DNIS = {'00000000', '76543210', '70000000', '88888888', '12345678', '99999999'}

DUMMY_PHONES = {'987654321', '999999999', '988888888', '123456789', '000000000', '900000000'}

CONNECTORS = {'DO', 'DE', 'LOS', 'SAN', 'LAS', 'EL', 'SANTA', 'VDA', 'LA', 'DA', 'Y', 'DEL'}

PERUVIAN_SURNAME_EXCEPTIONS = {'DOMINGO', 'ALONSO', 'MATEO', 'ROSA', 'MARTIN', 'DAVID', 'FELIX', 'MARINO', 'SANTOS', 'SEGUNDO', 'DANIEL', 'SILVA', 'VALENTIN', 'NICOLAS', 'CRUZ', 'PABLO', 'PAZ', 'MIGUEL', 'ROMAN', 'RODRIGO', 'FELIPE', 'REYES', 'GERMAN', 'JULIAN', 'BENITO', 'LEON', 'SIMON', 'LUCAS', 'ANGEL', 'ANDRES', 'TOMAS', 'SALVADOR', 'VICENTE', 'GABRIEL', 'ESTEBAN', 'MARCOS', 'LUZ', 'LORENZO', 'ELIAS', 'SANTIAGO', 'RAMON', 'ISABEL', 'MATIAS', 'JESUS', 'RAFAEL', 'MARIANO'}

EXTRA_FIRST_NAMES = {'FERNANDA', 'MARIA', 'JHONNY', 'PORFIRIO', 'ROMULO', 'MANUEL', 'GREGORIO', 'PATRICIA', 'CLEMENCIA', 'MARCELO', 'EDGAR', 'CRISTIAN', 'RAMIRO', 'DIEGO', 'BRAYAN', 'SAMUEL', 'RUTH', 'MONICA', 'ALBERTO', 'WALTER', 'ABRAHAM', 'ROCIO', 'WILBERT', 'BERTHA', 'MAURICIO', 'YURI', 'FRANCISCO', 'ANA', 'RODOLFO', 'VANESSA', 'HENRY', 'FERNANDO', 'ANTONIO', 'NELLY', 'SANDRA', 'ALEXANDER', 'JESSICA', 'SERGIO', 'CLAUDIA', 'OSCAR', 'JORGE', 'JOSE', 'JAVIER', 'SONIA', 'WILBER', 'JOHNNY', 'JUVENAL', 'FIORELLA', 'ELMER', 'PERCY', 'ROGER', 'HUGO', 'MAGALY', 'IVAN', 'GUILLERMO', 'MARTHA', 'MILTON', 'ORLANDO', 'LEONARDO', 'RUBEN', 'KEVIN', 'NELSON', 'LILIANA', 'CARMEN', 'YESICA', 'OMAR', 'NORMA', 'MARLENI', 'GLADYS', 'CARLOS', 'VICTOR', 'ANTONY', 'ROSENDO', 'CORINA', 'FEDERICO', 'HECTOR', 'MAXIMO', 'JUAN', 'VICTORIA', 'DORIS', 'SILVIA', 'ALFREDO', 'HERNAN', 'DALIA', 'MILAGROS', 'ELENA', 'ESTHER', 'ROBERTO', 'MARISOL', 'LUCIA', 'ALEX', 'GERARDO', 'AUGUSTO', 'VERONICA', 'RENZO', 'EVER', 'ADOLFO', 'JHON', 'EDUARDO', 'GUSTAVO', 'MARCELA', 'ROGELIO', 'MARGARITA', 'MARLENY', 'TEOFILO', 'ERNESTO', 'RICARDO', 'KARINA', 'OLGA', 'WILLY', 'HUMBERTO', 'PAUL', 'WILMER', 'BERNARDO', 'LAURA', 'ISMAEL', 'EDITH', 'NESTOR', 'JUANA', 'YANETH', 'FREDDY', 'EFRAIN', 'SUSANA', 'JOEL', 'ELIZABETH', 'PEDRO', 'MARIO', 'EDWIN', 'RENATO', 'DIONISIO', 'EUSEBIO', 'OSWALDO', 'JULIA', 'LUIS', 'ISAAC', 'MARCO', 'FIDEL', 'GONZALO', 'MIRIAM', 'YOLANDA', 'MAURO', 'ROLANDO', 'BEATRIZ', 'RAUL', 'ANTHONY', 'LOURDES', 'EMILIO', 'SOFIA', 'JOAQUIN', 'ARMANDO', 'WILFREDO', 'GILBERTO', 'SARA', 'VIRGINIA', 'JULIO', 'BRYAN', 'IRMA', 'IGNACIO', 'REYNALDO', 'CESAR', 'RONALD', 'MOISES', 'NANCY', 'ELVIS', 'ULISES', 'FREDY', 'TEODORO', 'TERESA', 'NOEMI', 'ENRIQUE', 'ANGIE', 'CHRISTIAN', 'SAUL', 'JAIME', 'ALEJANDRO', 'JONATHAN', 'ARTURO', 'SEBASTIAN', 'MARCELINO', 'ZOILA', 'WILLIAM', 'WILSON'}

NON_NAME_WORDS = {'CALETA', 'TESORERO', 'DIRIGENTE', 'GERENTE', 'MINAM', 'APELLIDOS', 'ESPECIALISTA', 'TACNA', 'TELEFONO', 'ASOC', 'COCACHACRA', 'FIRMA', 'TEC', 'ARMADOR', 'NOMBRES', 'MOQUEGUA', 'GREMIO', 'CORREO', 'DNI', 'IMARPE', 'PESCADORES', 'VOCAL', 'PESCA', 'COORDINADOR', 'PISCO', 'CELULAR', 'SOCIO', 'NONE', 'LAMBAYEQUE', 'DR', 'NULL', 'SECRETARIA', 'VICEPRESIDENTE', 'SR', 'REPRESENTANTE', 'CALLAO', 'DIRECTOR', 'ARTESANAL', 'SAMA', 'SRA', 'ABOG', 'PIURA', 'NOMBRE', 'DIRECTORA', 'ASISTENTE', 'PESCADOR', 'PRESIDENTA', 'PRESIDENTE', 'MORRO', 'PARTICIPANTE', 'ASOCIACION', 'PUERTO', 'MATARANI', 'LIC', 'ING', 'SECRETARIO', 'COOPERATIVA', 'OSPA', 'TUMBES', 'FONDEPES', 'CHANCAY', 'PUCUSANA', 'BOLICHE', 'DIRIGENTA', 'AREQUIPA', 'ILO', 'SINDICATO', 'SOCIA', 'PESCADORA', 'APELLIDO', 'PRODUCE', 'ANCASH', 'LIMA', 'DELEGADO', 'FISCAL', 'CERCO', 'TESORERA', 'JEFE', 'ARMADORES'}

REGIONS_PLACES = {'ICA (SUR)', 'CHINCHA', 'SUR', 'LIMA CENTRO', 'UCAYALI', 'ICA SUR', 'CUSCO', 'MOLLENDO', 'LOS ORGANOS', 'LORETO', 'TACNA', 'HUANUCO', 'COCACHACRA', 'MATARANI', 'MORRO SAMA', 'LA LIBERTAD', 'NORTE', 'MOQUEGUA', 'SAN ANDRES', 'BARRANCA', 'CAMANA', 'SANTA ROSA', 'TUMBES', 'SUPE', 'VENTANILLA', 'EL NURO', 'AREQUIPA (SUR)', 'PARACHIQUE', 'CHANCAY', 'PUCUSANA', 'HUACHO', 'PISCO', 'AREQUIPA', 'PARACAS', 'LAMBAYEQUE', 'ILO', 'CAJAMARCA', 'CABO BLANCO', 'MARCONA', 'JUNIN', 'ANCON', 'CENTRO', 'SECHURA', 'CALLAO', 'ATICO', 'SALAVERRY', 'SAN JOSE', 'ANCASH', 'PUNO', 'PERU', 'CHORRILLOS', 'LIMA', 'PIURA', 'PAITA', 'LIMA (CENTRO)', 'CHIMBOTE', 'ICA', 'MANCORA', 'QUILCA'}

GENERIC_ROLES = {'TESORERO', 'DIRIGENTE', 'GERENTE', 'ASOCIACION DE ARMADORES', 'EMPRESA', 'PRESIDENTA', 'BUZO', 'GREMIO DE PESCADORES ARTESANALES', 'PRESIDENTE', 'PATRON', 'ASOCIACION', 'ASOCIACION NACIONAL', 'SECRETARIO', 'COOPERATIVA', 'ARMADOR', 'INDEPENDIENTE', 'OSPA', 'GREMIO', 'ASOCIACION PESCADORES', 'ASOCIACION PESCADORES ARTESANALES CALETA', 'COMISION', 'PRODUCTOR', 'PESCADORES ARTESANALES', 'PESCADOR ARTESANAL', 'PESCADORES', 'VOCAL', 'COMERCIANTE', 'MARICULTOR', 'ASOCIACION DE ARMADORES ARTESANALES', 'MYPES', 'DIRIGENTA', 'SOCIO', 'MYPE', 'ASOCIACION PESCADORES ARTESANALES', 'SINDICATO', 'ASOCIACION DE PESCADORES', 'SOCIA', 'ASOCIACION ARMADORES', 'ASOCIACION DE PESCADORES ARTESANALES CALETA', 'PERSONAL', 'OSPAS', 'VICEPRESIDENTE', 'REPRESENTANTE', 'GREMIO DE PESCADORES', 'GREMIO PESCADORES', 'TRIPULANTE', 'ASOCIACION DE PESCADORES ARTESANALES', 'ASOCIACION DE ARTESANOS', 'DELEGADO', 'FISCAL', 'PARTICULAR', 'ARMADORES', 'PESCADOR'}

PUBLIC_ENTITY_RE = re.compile(
    r"\b(PRODUCE|FONDEPES|IMARPE|SANIPES|MINAM|SERNANP|DICAPI|MUNICIPALIDAD|GOBIERNO\s+REGIONAL|GORE\b|"
    r"DIREPRO|GERPRO|DGPA|DVPA|DGSFS|DGAAMI|DGAC|DGAA|OAIPCS|COMPRAS\s*MYPERU|MINISTERIO|CONGRESO|"
    r"DEFENSORIA|PREFECTURA|CAPITANIA|SERFOR|ANA\b|OEFA|SUNAT|RENIEC|INDECOPI|ESSALUD|PNP|PCM)\b"
)

FEDERATION_RE = re.compile(
    r"\b(FIUPAP|MACRO\s*SUR|MACROSUR|AAPASUR|SONAPESCA|FENETEP|FEPAP|FEDERACION|CONFEDERACION|"
    r"CONSEJO\s+(NACIONAL|REGIONAL|MACROREGIONAL)|COPHAR|FRENTE\s+DE\s+DEFENSA|COORDINADORA)\b"
)

BOILERPLATE_STOP = {'E', 'CALETA', 'LOS', 'RECURSOS', 'EL', 'ZONA', 'MARITIMA', 'PESQUERO', 'POR', 'ARTESANALES', 'DPA', 'CONSUMO', 'BASE', 'MARICULTORES', 'DISTRITO', 'PROPIETARIOS', 'SINDICATO', 'PRODUCTORES', 'CON', 'ASOCIACION', 'BAHIA', 'EMBARCACIONES', 'UNICA', 'UNICO', 'A', 'PUERTO', 'PESQUERA', 'OSPAS', 'PLAYA', 'COOPERATIVA', 'ARMADOR', 'LAS', 'PESQUEROS', 'HIDROBIOLOGICOS', 'EXTRACTORES', 'ARTESANAL', 'OSPA', 'GREMIO', 'SOCIAL', 'CASERIO', 'COMITE', 'HUMANO', 'EN', 'AL', 'SECTOR', 'REGION', 'MARITIMOS', 'DE', 'CENTRAL', 'PARA', 'ORGANIZACION', 'PESCADORES', 'SECCION', 'DIRECTO', 'ANEXO', 'PROVINCIA', 'LA', 'ARMADORES', 'EXTRACTORAS', 'PESCADOR', 'PESCA', 'ACUICULTORES', 'Y', 'DEL'}

KNOWN_ACRONYMS = {'ASPEARPC', 'ASOPEN', 'SPAEMIM', 'SPAEMPA', 'ASPARMM', 'SUTPA', 'ASPADSA', 'AAPASUR', 'ASEPA', 'ASPAOSA', 'APABC', 'SUPABCPI', 'APAT', 'ASARMUP', 'ABPUSA', 'APPEA', 'ASTRAMUPAMA', 'ATBAIM', 'FIUPAP', 'APERPARH', 'MACROSUR', 'SONAPESCA', 'COPHAR', 'GREDEPESARPA', 'APADEXPO', 'ASPAQA', 'APAB', 'ASPA', 'APEPDC', 'SUTRAMAR', 'APAPPT', 'AASPA', 'APACMC', 'APARMACEIQ', 'FENETEP', 'ASPARM', 'ASARMATM', 'AASPAC', 'APESCAA'}

RENIEC_GEO_PATTERNS = [('\\bMORRO\\s*SAMA\\b|\\bVILA\\s*VILA\\b|\\bPUERTO\\s*GRAU\\b|\\bBOCA\\s*DEL\\s*RIO\\b|\\bMORA\\s*SARA\\b|\\bMOLLO\\s*SANO\\b|\\bMONO\\s*SANO\\b|\\bHONDO\\s*SAMA\\b', '220109', 'TACNA_SAMA'), ('\\bCOCACHACRA\\b', '040502', 'AREQUIPA_COCACHACRA'), ('\\bMATARANI\\b|\\bISLAY\\b', '040504', 'AREQUIPA_ISLAY'), ('\\bMOLLENDO\\b', '040501', 'AREQUIPA_MOLLENDO'), ('\\bATICO\\b', '040303', 'AREQUIPA_ATICO'), ('\\bLOMAS\\b', '040310', 'AREQUIPA_LOMAS'), ('\\bQUILCA\\b', '040207', 'AREQUIPA_QUILCA'), ('\\bCAMANA\\b', '040201', 'AREQUIPA_CAMANA'), ('\\bCARAVELI\\b|\\bCHALA\\b', '040306', 'AREQUIPA_CHALA'), ('\\bILO\\b', '170301', 'MOQUEGUA_ILO'), ('\\bPUCUSANA\\b', '140123', 'LIMA_PUCUSANA'), ('\\bCHORRILLOS\\b', '140108', 'LIMA_CHORRILLOS'), ('\\bANCON\\b', '140102', 'LIMA_ANCON'), ('\\bCHANCAY\\b', '140805', 'LIMA_CHANCAY'), ('\\bHUACHO\\b', '140501', 'LIMA_HUACHO'), ('\\bSUPE\\b', '141004', 'LIMA_SUPE'), ('\\bBARRANCA\\b', '141001', 'LIMA_BARRANCA'), ('\\bCANETE\\b|\\bCERRO\\s*AZUL\\b', '140404', 'LIMA_CANETE'), ('\\bVENTANILLA\\b', '240106', 'CALLAO_VENTANILLA'), ('\\bCALLAO\\b', '240101', 'CALLAO_CALLAO'), ('\\bSAN\\s*ANDRES\\b|\\bDESAR\\s*ANDRES\\b', '100507', 'ICA_SAN_ANDRES'), ('\\bPARACAS\\b|\\bLAGUNILLAS\\b|\\bCHACO\\b', '100506', 'ICA_PARACAS'), ('\\bPISCO\\b', '100501', 'ICA_PISCO'), ('\\bMARCONA\\b|\\bSAN\\s*JUAN\\s*DE\\s*MARCONA\\b', '100304', 'ICA_MARCONA'), ('\\bCHINCHA\\b|\\bTAMBO\\s*DE\\s*MORA\\b', '100201', 'ICA_CHINCHA'), ('\\bPARACHIQUE\\b|\\bPANACHIQUE\\b|\\bSECHURA\\b|\\bBAYOVAR\\b|\\bCONSTANTE\\b|\\bMATACABALLO\\b|\\bPUERTO\\s*RICO\\b', '190801', 'PIURA_SECHURA'), ('\\bLOS\\s*ORGANOS\\b|\\bEL\\s*NURO\\b|\\bEL\\s*PURO\\b|\\bORGANOS\\b', '190705', 'PIURA_LOS_ORGANOS'), ('\\bCABO\\s*BLANCO\\b|\\bEL\\s*ALTO\\b', '190703', 'PIURA_EL_ALTO'), ('\\bMANCORA\\b', '190706', 'PIURA_MANCORA'), ('\\bTALARA\\b|\\bNEGRITOS\\b|\\bLOBITOS\\b', '190701', 'PIURA_TALARA'), ('\\bPAITA\\b|\\bLA\\s*TORTUGA\\b|\\bYACILA\\b|\\bLA\\s*ISLILLA\\b|\\bCOLAN\\b', '190501', 'PIURA_PAITA'), ('\\bSAN\\s*JOSE\\b', '130309', 'LAMBAYEQUE_SAN_JOSE'), ('\\bSANTA\\s*ROSA\\b', '130113', 'LAMBAYEQUE_SANTA_ROSA'), ('\\bMORROPE\\b|\\bDOS\\s*PALOS\\b', '130306', 'LAMBAYEQUE_MORROPE'), ('\\bPIMENTEL\\b', '130110', 'LAMBAYEQUE_PIMENTEL'), ('\\bCHICLAYO\\b', '130101', 'LAMBAYEQUE_CHICLAYO'), ('\\bSALAVERRY\\b', '120108', 'LA_LIBERTAD_SALAVERRY'), ('\\bPACASMAYO\\b', '120704', 'LA_LIBERTAD_PACASMAYO'), ('\\bMALABRIGO\\b|\\bRAZURI\\b|\\bCHICAMA\\b', '120806', 'LA_LIBERTAD_RAZURI'), ('\\bHUANCHACO\\b', '120104', 'LA_LIBERTAD_HUANCHACO'), ('\\bCHIMBOTE\\b|\\bCOISHCO\\b|\\bSAMANCO\\b', '021301', 'ANCASH_CHIMBOTE'), ('\\bCASMA\\b', '020601', 'ANCASH_CASMA'), ('\\bHUARMEY\\b|\\bCULEBRAS\\b', '022001', 'ANCASH_HUARMEY'), ('\\bZORRITOS\\b|\\bACAPULCO\\b|\\bCANCAS\\b', '230201', 'TUMBES_ZORRITOS'), ('\\bPUERTO\\s*PIZARRO\\b|\\bLA\\s*CRUZ\\b', '230101', 'TUMBES_TUMBES'), ('\\bTACNA\\b', '220000', 'TACNA'), ('\\bAREQUIPA\\b', '040000', 'AREQUIPA'), ('\\bMOQUEGUA\\b', '170000', 'MOQUEGUA'), ('\\bICA\\b', '100000', 'ICA'), ('\\bPIURA\\b', '190000', 'PIURA'), ('\\bLAMBAYEQUE\\b|\\bLAMBAYECUE\\b', '130000', 'LAMBAYEQUE'), ('\\bLA\\s*LIBERTAD\\b', '120000', 'LA_LIBERTAD'), ('\\bANCASH\\b', '020000', 'ANCASH'), ('\\bTUMBES\\b', '230000', 'TUMBES'), ('\\bLIMA\\b', '140000', 'LIMA'), ('\\bJUNIN\\b', '110000', 'JUNIN'), ('\\bPUNO\\b', '200000', 'PUNO'), ('\\bCUSCO\\b', '070000', 'CUSCO'), ('\\bCAJAMARCA\\b', '060000', 'CAJAMARCA'), ('\\bLORETO\\b', '150000', 'LORETO'), ('\\bUCAYALI\\b', '250000', 'UCAYALI'), ('\\bHUANUCO\\b', '090000', 'HUANUCO')]

EMAIL_RE = re.compile(r"^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$")

PHONE_PE_RE = re.compile(r"^9\d{8}$")

DNI_8_RE = re.compile(r"^\d{8}$")

PARTICLES = {'LOS', 'SAN', 'LAS', 'SANTA', 'VDA', 'DO', 'DE', 'LA', 'DA', 'Y', 'DEL'}

NOISE_LEX = {'CALETA', 'TESORERO', 'DIRIGENTE', 'GERENTE', 'MINAM', 'ESPECIALISTA', 'PRESIDENTA', 'PRESIDENTE', 'MORRO', 'TACNA', 'ASOCIACION', 'ASOC', 'TELEFONO', 'COCACHACRA', 'PUERTO', 'MATARANI', 'FIRMA', 'LIC', 'ING', 'SECRETARIO', 'TEC', 'COOPERATIVA', 'ARMADOR', 'MOQUEGUA', 'OSPA', 'GREMIO', 'CORREO', 'TUMBES', 'FONDEPES', 'DNI', 'IMARPE', 'PESCADORES', 'VOCAL', 'PESCA', 'CHANCAY', 'PUCUSANA', 'COORDINADOR', 'PISCO', 'BOLICHE', 'CELULAR', 'DIRIGENTA', 'AREQUIPA', 'SOCIO', 'LAMBAYEQUE', 'ILO', 'SINDICATO', 'DR', 'SOCIA', 'NULL', 'PESCADORA', 'SECRETARIA', 'VICEPRESIDENTE', 'SR', 'PRODUCE', 'REPRESENTANTE', 'CALLAO', 'DIRECTOR', 'ANCASH', 'ARTESANAL', 'SAMA', 'SRA', 'LIMA', 'ABOG', 'PIURA', 'DIRECTORA', 'DELEGADO', 'CERCO', 'FISCAL', 'TESORERA', 'JEFE', 'ARMADORES', 'PESCADOR'}

BASE_OCR_COST = {('A', 'O'): 0.35, ('N', 'R'): 0.35, ('A', 'E'): 0.4, ('O', 'U'): 0.35, ('H', 'M'): 0.45, ('I', 'L'): 0.3, ('M', 'N'): 0.35, ('O', 'S'): 0.5, ('G', 'Q'): 0.35, ('D', 'R'): 0.45, ('H', 'L'): 0.45, ('F', 'R'): 0.45, ('C', 'E'): 0.4, ('I', 'Y'): 0.3, ('B', 'V'): 0.3, ('S', 'Z'): 0.25, ('C', 'S'): 0.3, ('G', 'J'): 0.4, ('P', 'B'): 0.4, ('C', 'G'): 0.4, ('U', 'V'): 0.3, ('K', 'C'): 0.35, ('T', 'F'): 0.45, ('L', 'T'): 0.45, ('N', 'U'): 0.4, ('0', '6'): 0.4, ('0', '8'): 0.45, ('1', '7'): 0.35, ('1', '4'): 0.45, ('2', '7'): 0.45, ('3', '8'): 0.35, ('3', '5'): 0.45, ('4', '9'): 0.35, ('5', '6'): 0.4, ('5', '8'): 0.45, ('6', '8'): 0.35, ('7', '9'): 0.45, ('0', '9'): 0.45, ('0', 'O'): 0.2, ('1', 'I'): 0.2, ('1', 'L'): 0.25, ('3', 'E'): 0.25, ('3', 'B'): 0.25, ('5', 'S'): 0.25, ('6', 'E'): 0.3, ('6', 'G'): 0.25, ('8', 'B'): 0.25, ('4', 'A'): 0.3, ('7', 'T'): 0.3, ('9', 'G'): 0.3}

OCR_DIGIT_MAP = {48: 'O', 49: 'I', 51: 'E', 52: 'A', 53: 'S', 54: 'E', 55: 'T', 56: 'B', 57: 'G'}

B1_POS_PAIRS = [('ASOCIACION DE ARMADORES DEL SUR DE PESCA ARTESANAL DE CERCO DE 10-20', 'AASPAC -10-20'), ('ASOCIACION DE ARMADORES DEL SUR DE PESCA ARTESANAL DE CERCO DE 10-20 AASPA', 'AASPOC - 10 - 20'), ('ASOCIACION DE ARMADORES DEL SUR DE PESCA ARTESANAL DE CERCO DE 10-20', 'AASPA - ASOCIACION DE ARMADORES DEL SUR DE PESCA ARTESANAL DE CERCO DE 10-20'), ('GREMIO PESCADORES ARTESANALES - PARACHIQUE', 'GREDEPESARPA'), ('GREMIO PESCADORES ARTESANALES - PARACHIQUE', 'GNEDEPESARPA'), ('GREDEPESARPA PARACHIQUE - SECHURA', 'ENEMIGO PESCADORES ARTESANALES PANACHIQUE'), ('GREMIO PESCADORES ARTESANALES - PARACHIQUE', '6PEDE PESAR PA RACACHIQUE'), ('AAPASUR', 'ASOCIACION DE ARMADORES DE PESCA ARTESANAL DEL SUR - AAPASUR'), ('AAPASUR', 'ASOCIACION DE ARMADORES DE PESCA ARTESANAL DEL SUR -'), ('FIUPAP', 'FEDERACION DE INTEGRACION Y UNIFICACION DE LOS PESCADORES ARTESANALES DEL PERU- FIUPAP.'), ('MACROSUR', 'MACRO SUR (FEDERACION DE PESCADORES ARTESANALES DE LA MACRO SUR)'), ('ASOCIACION DE PESCADORES ARTESANALES DE BOLICHITOS DEL CERCO DE MORRO SAMA', 'ASOCIACION DE BOLICHO DE MORRO SAMA'), ('ASOCIACION DE PESCADORES ARTESANALES DE BOLICHITOS DEL CERCO DE MORRO SAMA', 'ASOCIACION DE PESCADORES ARTESANALES DE BOLICHITOS DE CERCO DE MORRO SAMA - TACNA'), ('ASOCIACION DE ARMADORES Y PESCADORES DE BOLICHE DE CONSUMO HUMANO ARTESANALES SAN PEDRO DEL MORRO SAMA', 'SAN PEDRO DEL MORRO SAMA'), ('GREMIO EL NURO', 'GREMIO EL PURO'), ('GREMIO EL NURO', 'GRAMIO EL NURO'), ('GREMIO LOS ORGANOS', 'EREMINO LOS ORGANOS'), ('GREMIO LOS ORGANOS', 'PREMIO LOS ORGANOS'), ('GREMIO DE PUCUSANA', 'GREMIO DE PESCADORES PUCUSANA'), ('GREMIO DE PUCUSANA', 'G REMIO DE PESCADORES DE PUCUSANA'), ('GREMIO DE PUCUSANA', 'ASOCIACION GENIO PESCAORES PUCUSANA'), ('ABPUSA', 'ABPUSA-PISCO'), ('ABPUSA', 'A3PUSA'), ('ABPUSA-PISCO', 'AEPUSA PISCO'), ('SPAEMIM', 'SINDICATO DE PESCADORES ARTESANALES EXTRACTORES DE MARISCOS DE ISLAY MATARANI'), ('ASPADSA', 'ASOCIACION SINDICATO DE PESCADORES ARTESANALES DEL DISTRITO DE SAN ANDRES'), ('ASARMATM', 'ASARMATM (ASOCIACION DE ARMADORES ARTESANALES MATARANI MOLLENDO)'), ('APPEA', 'ASOCIACION DE PESCADORES PROPIETARIOS DE EMBARCACIONES ARTESANALES'), ('ASPAQA', 'ASOCIACION DE PESCADORES ARMADORES ARTESANALES DEL PUERTO MENOR DE QUILCA'), ('COOPERATIVA PESQUERA SEHOUNOS NO. RAYBR CO TORTUGA', 'COOPERATIVA CA TONTUOA')]

B1_HARD_NEG_PAIRS = [('ASOCIACION DE PESCADORES ARTESANALES DE BOLICHITOS DEL CERCO DE MORRO SAMA', 'ASOCIACION DE ARMADORES Y PESCADORES DE BOLICHE DE CONSUMO HUMANO ARTESANALES SAN PEDRO DEL MORRO SAMA'), ('ASOCIACION DE PESCADORES ARTESANALES DE BOLICHITOS DEL CERCO DE MORRO SAMA', 'ASOC. PESCADORES ARTESANALES PINTEROS MORRO SAMA.'), ('ASOCIACION DE PESCADORES ARTESANALES DE BOLICHITOS DEL CERCO DE MORRO SAMA', 'ASOC. DE PESCADORES ARTESANALES ALMIRANTE MIGUEL GRAU DE MORRO SAMA Y AREAS DE DESARROLLO DE LA PESCA ARTESANAL'), ('ASOCIACION DE ARMADORES Y PESCADORES DE BOLICHE DE CONSUMO HUMANO ARTESANALES SAN PEDRO DEL MORRO SAMA', 'ASOC. PESCADORES ARTESANALES PINTEROS MORRO SAMA.'), ('GREMIO LOS ORGANOS', 'GREMIO EL NURO'), ('GREMIO LOS ORGANOS', 'GREMIO EL PURO'), ('AAPASUR', 'AASPAC -10-20'), ('AAPASUR', 'MACROSUR'), ('ASOCIACION DE ARMADORES DE PESCA ARTESANAL DEL SUR - AAPASUR', 'ASOCIACION DE ARMADORES DEL SUR DE PESCA ARTESANAL DE CERCO DE 10-20'), ('ASOCIACION DE ARMADORES BOLICHITOS ARTESANALES DEL PUERTO DE ILO', 'ASOCIACION DE ARMADORES DE PESCA ARTESANAL DEL SUR - AAPASUR'), ('ASARMATM', 'SPAEMIM'), ('ASARMATM', 'ASOCIACION DE ARMADORES DE BOLICHITOS ARTESANALES DE ISLAY MATARANI'), ('SPAEMIM', 'ASOCIACION DE ARMADORES DE BOLICHITOS ARTESANALES DE ISLAY MATARANI'), ('ASOCIACION DE ARMADORES ARTESANALES MATARANI MOLLENDO', 'SINDICATO DE PESCADORES ARTESANALES EXTRACTORES DE MARISCOS DE ISLAY MATARANI'), ('ABPUSA-PISCO', 'ASPADSA'), ('ASOC. CORTINEROS SAN ANDRES', 'ASOC. DE PESCADORES DE PUERTO DE ILO'), ('ASOC. PESCADORES DE CORTINA Y AYAPUES SAN ANDRES', 'ASPADSA'), ('ASARMATM', 'ASARMUP'), ('ASPADSA', 'ASPAOSA'), ('ASPADSA', 'ASPAQA'), ('ASPAOSA', 'ASPAQA'), ('ASOCIACION NACIONAL DE PESCADORES ARTESANALES', 'ASOCIACION ARMADORES DE LAMBAYEQUE'), ('ASOCIACION DE CAMARONEROS', 'ASOCIACION DE PESCADORES DE ORILLA'), ('GREMIO PESCADORES ARTESANALES - PARACHIQUE', 'COOPERATIVA PESQUERA LA TORTUGA PAITA'), ('GREDEPESARPA', 'APADEXPO')]

DUMMY_CELS = {'987654321', '988888888', '123456789', '999999999', '900000000'}

FUNC_WORDS = {'E', 'LOS', 'LAS', 'EL', 'POR', 'EN', 'AL', 'DE', 'PARA', 'CON', 'LA', 'A', 'Y', 'DEL'}

LEGAL_FORMS = {'GORE', 'FEDERACION', 'COOPERATIVA', 'GREMIO', 'COMITE', 'MUNICIPALIDAD', 'DIREPRO', 'MINISTERIO', 'SINDICATO', 'PCM', 'ASOCIACION', 'CONSEJO'}

TOPONYMS = {'PIMENTEL', 'CHINCHA', 'SUR', 'BLANCO', 'CHALA', 'MOLLENDO', 'CONSTANTE', 'LORETO', 'TORTUGA', 'MORRO', 'TACNA', 'BECARA', 'ISLILLA', 'COCACHACRA', 'BERNAL', 'MATARANI', 'TRUJILLO', 'TALARA', 'LOMAS', 'NORTE', 'MOQUEGUA', 'CAMANA', 'TUMBES', 'SUPE', 'ORGANOS', 'VENTANILLA', 'PROVINCIAS', 'PARACHIQUE', 'CHANCAY', 'BELEN', 'PUCUSANA', 'HUACHO', 'PISCO', 'JOSE', 'SAN', 'ROSA', 'AREQUIPA', 'PARACAS', 'YACILA', 'LAMBAYEQUE', 'ILO', 'MARQUEZ', 'MARCONA', 'JUNIN', 'ANCON', 'CENTRO', 'ACAPULCO', 'ATICO', 'CALLAO', 'SECHURA', 'SALAVERRY', 'ANCASH', 'GRAU', 'ANDRES', 'SAMA', 'PERU', 'BOCANA', 'CHORRILLOS', 'LIMA', 'VICE', 'PIURA', 'PAITA', 'CABO', 'CHIMBOTE', 'NURO', 'ICA', 'ISLAY', 'METROPOLITANA', 'MANCORA', 'ZORRITOS', 'QUILCA'}

BOILER = {'CALETA', 'RECURSOS', 'EL', 'MARITIMA', 'DPA', 'CONSUMO', 'BASE', 'MARICULTORES', 'PROPIETARIOS', 'FARO', 'PRODUCTORES', 'CON', 'ASOCIACION', 'UNICA', 'NACIONAL', 'PUERTO', 'GORE', 'FEDERACION', 'COOPERATIVA', 'PESQUEROS', 'EXTRACTORES', 'OSPA', 'GREMIO', 'SOCIAL', 'COMITE', 'MUNICIPALIDAD', 'EN', 'AL', 'SECTOR', 'REGION', 'PCM', 'PARA', 'PESCADORES', 'ANEXO', 'PROVINCIA', 'CONSEJO', 'LA', 'DISTRITAL', 'PROVINCIAL', 'PESCA', 'Y', 'DEL', 'E', 'LOS', 'UNIFICADA', 'POR', 'ARTESANALES', 'DISTRITO', 'MINISTERIO', 'SINDICATO', 'REGIONAL', 'EMBARCACIONES', 'UNICO', 'A', 'PESQUERA', 'OSPAS', 'LAS', 'HIDROBIOLOGICOS', 'ARTESANAL', 'HUMANO', 'DIREPRO', 'MARITIMOS', 'DE', 'ORGANIZACION', 'DIRECTO', 'ARMADORES', 'MENOR', 'EXTRACTORAS', 'PESCADOR'}

GENERIC_ACRO_PREFIXES = ('ASPARM', 'ASARM', 'ASPA', 'APES', 'SPAE', 'ASOC', 'APAR', 'APER', 'SUPA', 'SUTP')

RENIEC_GEO_CALETA = [('\\bMORRO\\s*SAMA\\b|\\bVILA\\s*VILA\\b|\\bPUERTO\\s*GRAU\\b|\\bBOCA\\s*DEL\\s*RIO\\b|\\bMORA\\s*SARA\\b|\\bMOLLO\\s*SANO\\b|\\bMONO\\s*SANO\\b|\\bHONDO\\s*SAMA\\b', '220109', '220109'), ('\\bCOCACHACRA\\b', '040502', '040502'), ('\\bMATARANI\\b|\\bISLAY\\b', '040504', '040504'), ('\\bMOLLENDO\\b', '040501', '040501'), ('\\bATICO\\b', '040303', '040303'), ('\\bLOMAS\\b', '040310', '040310'), ('\\bQUILCA\\b', '040207', '040207'), ('\\bCAMANA\\b', '040201', '040201'), ('\\bCARAVELI\\b|\\bCHALA\\b', '040306', '040306'), ('\\bILO\\b', '170301', '170301'), ('\\bPUCUSANA\\b', '140123', '140123'), ('\\bCHORRILLOS\\b', '140108', '140108'), ('\\bANCON\\b', '140102', '140102'), ('\\bCHANCAY\\b', '140805', '140805'), ('\\bHUACHO\\b', '140501', '140501'), ('\\bSUPE\\b', '141004', '141004'), ('\\bBARRANCA\\b', '141001', '141001'), ('\\bCANETE\\b|\\bCERRO\\s*AZUL\\b', '140404', '140404'), ('\\bVENTANILLA\\b', '240106', '240106'), ('\\bCALLAO\\b', '240101', '240101'), ('\\bSAN\\s*ANDRES\\b|\\bDESAR\\s*ANDRES\\b', '100507', '100507'), ('\\bPARACAS\\b|\\bLAGUNILLAS\\b|\\bCHACO\\b', '100506', '100506'), ('\\bPISCO\\b', '100501', '100501'), ('\\bMARCONA\\b|\\bSAN\\s*JUAN\\s*DE\\s*MARCONA\\b', '100304', '100304'), ('\\bCHINCHA\\b|\\bTAMBO\\s*DE\\s*MORA\\b', '100201', '100201'), ('\\bPARACHIQUE\\b|\\bPANACHIQUE\\b|\\bSECHURA\\b|\\bBAYOVAR\\b|\\bCONSTANTE\\b|\\bMATACABALLO\\b', '190801', '190801'), ('\\bEL\\s*NURO\\b|\\bEL\\s*PURO\\b|\\bNURO\\b', '190705', '190705_NURO'), ('\\bLOS\\s*ORGANOS\\b|\\bORGANOS\\b', '190705', '190705_ORG'), ('\\bCABO\\s*BLANCO\\b|\\bEL\\s*ALTO\\b', '190703', '190703'), ('\\bMANCORA\\b', '190706', '190706'), ('\\bTALARA\\b|\\bNEGRITOS\\b|\\bLOBITOS\\b', '190701', '190701'), ('\\bPAITA\\b|\\bLA\\s*TORTUGA\\b|\\bYACILA\\b|\\bLA\\s*ISLILLA\\b|\\bCOLAN\\b', '190501', '190501'), ('\\bSAN\\s*JOSE\\b', '130309', '130309'), ('\\bSANTA\\s*ROSA\\b', '130113', '130113'), ('\\bMORROPE\\b|\\bDOS\\s*PALOS\\b', '130306', '130306'), ('\\bPIMENTEL\\b', '130110', '130110'), ('\\bCHICLAYO\\b', '130101', '130101'), ('\\bSALAVERRY\\b', '120108', '120108'), ('\\bPACASMAYO\\b', '120704', '120704'), ('\\bMALABRIGO\\b|\\bRAZURI\\b|\\bCHICAMA\\b', '120806', '120806'), ('\\bHUANCHACO\\b', '120104', '120104'), ('\\bCHIMBOTE\\b|\\bCOISHCO\\b|\\bSAMANCO\\b', '021301', '021301'), ('\\bCASMA\\b', '020601', '020601'), ('\\bHUARMEY\\b|\\bCULEBRAS\\b', '022001', '022001'), ('\\bZORRITOS\\b|\\bACAPULCO\\b|\\bCANCAS\\b', '230201', '230201'), ('\\bPUERTO\\s*PIZARRO\\b|\\bLA\\s*CRUZ\\b', '230101', '230101'), ('\\bTACNA\\b', '220000', '220000'), ('\\bAREQUIPA\\b', '040000', '040000'), ('\\bMOQUEGUA\\b', '170000', '170000'), ('\\bICA\\b', '100000', '100000'), ('\\bPIURA\\b', '190000', '190000'), ('\\bLAMBAYEQUE\\b|\\bLAMBAYECUE\\b', '130000', '130000'), ('\\bLA\\s*LIBERTAD\\b', '120000', '120000'), ('\\bANCASH\\b', '020000', '020000'), ('\\bTUMBES\\b', '230000', '230000'), ('\\bLIMA\\b', '140000', '140000'), ('\\bJUNIN\\b', '110000', '110000'), ('\\bPUNO\\b', '200000', '200000'), ('\\bCUSCO\\b', '070000', '070000'), ('\\bCAJAMARCA\\b', '060000', '060000'), ('\\bLORETO\\b', '150000', '150000'), ('\\bUCAYALI\\b', '250000', '250000'), ('\\bHUANUCO\\b', '090000', '090000')]

DEFAULT_PATHS = {'raw_pdf24': 'salida_pdf24.csv', 'val_eventos': 'validacion_eventos_campeon_resuelto.csv', 'val_actores': 'validacion_actores_campeon_resuelto.csv', 'val_ospas': 'validacion_ospas_campeon_resuelto.csv', 'pg_actores': 'actores_pii_final.csv', 'pg_organizaciones': 'organizaciones_pii.csv', 'output_dir': '.', 'excel_filename': 'base_integrada_gold_avisa-v2.xlsx'}

NULL_LITERALS = {'ninguno', 'na', '--', 's/n', 'null', 'none', '-', 'n/a', 'nan', 'sin dato'}

DOMAIN_FIXES = [('@producce\\.gob\\.pe$', '@produce.gob.pe'), ('@g\\.mail\\.com\\.?$', '@gmail.com'), ('@9mail$', '@gmail.com'), ('@gmail\\.?$', '@gmail.com'), ('@hotmail\\.?$', '@hotmail.com'), ('@hotm$', '@hotmail.com'), ('@fondepes\\.org\\.p\\.?$', '@fondepes.gob.pe')]

CARGO_MAP = [('\\bVICE\\s*PRESIDENT', 'VICEPRESIDENTE'), ('\\bPRESIDENT', 'PRESIDENTE'), ('\\bSEC(RETARI[OA])?\\.?\\s*(GEN|GRAL)', 'SECRETARIO GENERAL'), ('\\bSEC(RETARI[OA])?\\.?\\s*(DE\\s+)?ACT', 'SECRETARIO DE ACTAS'), ('\\bSEC(RETARI[OA])?\\.?', 'SECRETARIO'), ('\\bTESORER', 'TESORERO'), ('\\bFISCAL\\b', 'FISCAL'), ('\\bVOCAL\\b', 'VOCAL'), ('\\bDIRIGENT', 'DIRIGENTE'), ('\\bARMADOR', 'ARMADOR'), ('\\bPESCADOR', 'PESCADOR ARTESANAL'), ('\\bSOCIO\\b|\\bSOCIA\\b|\\bASOCIAD', 'SOCIO'), ('\\bDELEGAD', 'DELEGADO'), ('\\bREPRESENTANT', 'REPRESENTANTE'), ('\\bDIRECTOR', 'DIRECTOR'), ('\\bGERENT', 'GERENTE'), ('\\bCOORDINADOR', 'COORDINADOR'), ('\\bESPECIALIST', 'ESPECIALISTA'), ('\\bASESOR', 'ASESOR'), ('\\bJEFE\\b|\\bJEFATURA', 'JEFE'), ('\\bSUPERVISOR', 'SUPERVISOR'), ('\\bTECNIC', 'TECNICO'), ('\\bALCALD', 'ALCALDE'), ('\\bREGIDOR', 'REGIDOR'), ('\\bMARICULTOR', 'MARICULTOR'), ('\\bBUZO\\b', 'BUZO')]

INEI_TO_RENIEC = {'1': '01', '2': '02', '3': '03', '4': '04', '5': '05', '6': '06', '7': '24', '8': '07', '9': '08', '10': '09', '11': '10', '12': '11', '13': '12', '14': '13', '15': '14', '16': '15', '17': '16', '18': '17', '19': '18', '20': '19', '21': '20', '22': '21', '23': '22', '24': '23', '25': '25'}

RENIEC_TO_INEI = {'01': '1', '02': '2', '03': '3', '04': '4', '05': '5', '06': '6', '24': '7', '07': '8', '08': '9', '09': '10', '10': '11', '11': '12', '12': '13', '13': '14', '14': '15', '15': '16', '16': '17', '17': '18', '18': '19', '19': '20', '20': '21', '21': '22', '22': '23', '23': '24', '25': '25'}

GEO_TABLE = [('\\bMORRO\\s*SAMA\\b|\\bVILA\\s*VILA\\b|\\bPUERTO\\s*GRAU\\b|\\bBOCA\\s*DEL\\s*RIO\\b|\\bMORA\\s*SARA\\b|\\bMOLLO\\s*SANO\\b|\\bMONO\\s*SANO\\b|\\bHONDO\\s*SAMA\\b', '23', '220109', '220109'), ('\\bCOCACHACRA\\b', '4', '040502', '040502'), ('\\bMATARANI\\b|\\bISLAY\\b', '4', '040504', '040504'), ('\\bMOLLENDO\\b', '4', '040501', '040501'), ('\\bATICO\\b', '4', '040303', '040303'), ('\\bLOMAS\\b', '4', '040310', '040310'), ('\\bQUILCA\\b', '4', '040207', '040207'), ('\\bCAMANA\\b', '4', '040201', '040201'), ('\\bCHALA\\b|\\bCARAVELI\\b', '4', '040306', '040306'), ('\\bILO\\b', '18', '170301', '170301'), ('\\bPUCUSANA\\b', '15', '140123', '140123'), ('\\bCHORRILLOS\\b', '15', '140108', '140108'), ('\\bANCON\\b', '15', '140102', '140102'), ('\\bCHANCAY\\b', '15', '140805', '140805'), ('\\bHUACHO\\b', '15', '140501', '140501'), ('\\bSUPE\\b', '15', '141004', '141004'), ('\\bBARRANCA\\b', '15', '141001', '141001'), ('\\bCANETE\\b|\\bCERRO\\s*AZUL\\b', '15', '140404', '140404'), ('\\bVENTANILLA\\b|\\bMARQUEZ\\b', '7', '240106', '240106'), ('\\bCALLAO\\b', '7', '240101', '240101'), ('\\bSAN\\s*ANDRES\\b|\\bDESAR\\s*ANDRES\\b', '11', '100507', '100507'), ('\\bPARACAS\\b|\\bLAGUNILLAS\\b|\\bCHACO\\b', '11', '100506', '100506'), ('\\bPISCO\\b', '11', '100501', '100501'), ('\\bMARCONA\\b|\\bSAN\\s*JUAN\\s*DE\\s*MARCONA\\b', '11', '100304', '100304'), ('\\bCHINCHA\\b|\\bTAMBO\\s*DE\\s*MORA\\b', '11', '100201', '100201'), ('\\bCONSTANTE\\b', '20', '190801', '190801_CONSTANTE'), ('\\bVICE\\b|\\bLETIRA\\b|\\bBECARA\\b', '20', '190806', '190806_VICE'), ('\\bBERNAL\\b|\\bSAN\\s*CRISTO\\b', '20', '190803', '190803_BERNAL'), ('\\bLA\\s*BOCANA\\b|\\bPARACHIQUE\\b|\\bPANACHIQUE\\b', '20', '190801', '190801_PARACHIQUE'), ('\\bSECHURA\\b|\\bBAYOVAR\\b|\\bMATACABALLO\\b|\\bPUERTO\\s*RICO\\b', '20', '190801', '190801'), ('\\bEL\\s*NURO\\b|\\bEL\\s*PURO\\b|\\bNURO\\b', '20', '190705', '190705_NURO'), ('\\bLOS\\s*ORGANOS\\b|\\bORGANOS\\b', '20', '190705', '190705_ORG'), ('\\bCABO\\s*BLANCO\\b|\\bEL\\s*ALTO\\b', '20', '190703', '190703'), ('\\bMANCORA\\b', '20', '190706', '190706'), ('\\bTALARA\\b|\\bNEGRITOS\\b|\\bLOBITOS\\b', '20', '190701', '190701'), ('\\bLA\\s*TORTUGA\\b', '20', '190501', '190501_TORTUGA'), ('\\bYACILA\\b', '20', '190501', '190501_YACILA'), ('\\bLA\\s*ISLILLA\\b|\\bISLILLA\\b', '20', '190501', '190501_ISLILLA'), ('\\bPUERTO\\s*NUEVO\\b|\\bPTO\\s*NUEVO\\b', '20', '190501', '190501_PTONUEVO'), ('\\bPAITA\\b|\\bCOLAN\\b', '20', '190501', '190501'), ('\\bSAN\\s*JOSE\\b', '14', '130309', '130309'), ('\\bSANTA\\s*ROSA\\b', '14', '130113', '130113'), ('\\bMORROPE\\b|\\bDOS\\s*PALOS\\b', '14', '130306', '130306'), ('\\bPIMENTEL\\b', '14', '130110', '130110'), ('\\bCHICLAYO\\b', '14', '130101', '130101'), ('\\bSALAVERRY\\b', '13', '120108', '120108'), ('\\bPUERTO\\s*MORIN\\b|\\bMORIN\\b', '13', '121201', '121201'), ('\\bPACASMAYO\\b', '13', '120704', '120704'), ('\\bMALABRIGO\\b|\\bRAZURI\\b|\\bCHICAMA\\b', '13', '120806', '120806'), ('\\bTRUJILLO\\b|\\bHUANCHACO\\b', '13', '120101', '120101'), ('\\bCHIMBOTE\\b|\\bISLA\\s*BLANCA\\b|\\bCOISHCO\\b|\\bSAMANCO\\b', '2', '021301', '021301'), ('\\bCASMA\\b', '2', '020601', '020601'), ('\\bHUARMEY\\b|\\bCULEBRAS\\b', '2', '022001', '022001'), ('\\bZORRITOS\\b|\\bCONTRALMIRANTE\\s*VILLAR\\b|\\bACAPULCO\\b|\\bCANCAS\\b', '24', '230201', '230201'), ('\\bCALETA\\s*GRAU\\b|\\bPUERTO\\s*PIZARRO\\b|\\bLA\\s*CRUZ\\b', '24', '230101', '230101'), ('\\bTACNA\\b', '23', '220000', '220000'), ('\\bAREQUIPA\\b', '4', '040000', '040000'), ('\\bMOQUEGUA\\b', '18', '170000', '170000'), ('\\bICA\\b', '11', '100000', '100000'), ('\\bPIURA\\b', '20', '190000', '190000'), ('\\bLAMBAYEQUE\\b|\\bLAMBAYECUE\\b', '14', '130000', '130000'), ('\\bLA\\s*LIBERTAD\\b', '13', '120000', '120000'), ('\\bANCASH\\b', '2', '020000', '020000'), ('\\bTUMBES\\b', '24', '230000', '230000'), ('\\bLIMA\\b', '15', '140000', '140000'), ('\\bJUNIN\\b', '12', '110000', '110000'), ('\\bLORETO\\b', '16', '150000', '150000'), ('\\bPUNO\\b', '21', '200000', '200000'), ('\\bCUSCO\\b', '8', '070000', '070000'), ('\\bCAJAMARCA\\b', '6', '060000', '060000'), ('\\bUCAYALI\\b', '25', '250000', '250000'), ('\\bHUANUCO\\b', '10', '090000', '090000')]

NON_ACRONYM_WORDS = {'CALETA', 'PUEBLO', 'AREA', 'MADERA', 'MARITIMO', 'COMUNIDAD', 'PESQUERO', 'EMPRESAS', 'INDUSTRIA', 'ACUICOLA', 'MOLLENDO', 'PERICO', 'TORTUGA', 'TACNA', 'MARINA', 'BONITO', 'GENERAL', 'DEFENSA', 'ORILLA', 'MOQUEGUA', 'CONCHA', 'SOCIAL', 'CALZADO', 'PROYECTO', 'UNION', 'CENTRAL', 'ORGANOS', 'CONSEJO', 'DISTRITAL', 'FLOTA', 'PESCA', 'PROVINCIAL', 'PISCO', 'YACILA', 'CORTINA', 'HUMANOS', 'RECURSO', 'LOCAL', 'REGIONAL', 'PERUANO', 'LITORAL', 'UNICO', 'TIERRA', 'CENTRO', 'EMPRENDE', 'AGUA', 'REDES', 'CALLAO', 'SALAVERRY', 'MOTOR', 'ALIANZA', 'ARTESANAL', 'MUNICIPAL', 'PERU', 'PUBLICO', 'PIURA', 'CHIMBOTE', 'MARISCOS', 'SOCIEDAD', 'NURO', 'GAMARRO', 'DIRECTO', 'MUJERES', 'ISLA', 'PERUANA', 'RECURSOS', 'SUR', 'TALLER', 'POTA', 'MARITIMA', 'EMPRESA', 'GAMARRA', 'TRUCHA', 'CONSUMO', 'BASE', 'PROGRAMA', 'PRIVADO', 'ISLILLA', 'MARISCO', 'NACIONAL', 'PUERTO', 'MATARANI', 'SERVICIO', 'LOMAS', 'NORTE', 'FUERZA', 'COMITE', 'TUMBES', 'CAMARON', 'SECTOR', 'FRENTE', 'COMERCIO', 'PARACHIQUE', 'CHANCAY', 'PUCUSANA', 'MERCADO', 'HUACHO', 'BOLICHE', 'NUEVO', 'ZONA', 'AREQUIPA', 'CUERO', 'MESA', 'MARCONA', 'BAHIA', 'COSTA', 'BUZOS', 'CHILCA', 'ANCON', 'PESQUERA', 'SANJOSE', 'PLAYA', 'SECHURA', 'ATICO', 'EQUIPO', 'ANCASH', 'ALTURA', 'CHICLAYO', 'VICE', 'LIMA', 'PAITA', 'TURISMO', 'CERCO', 'GRUPO', 'INDIRECTO', 'SUPE', 'TEXTIL', 'QUILCA'}

GENERIC_ACRO_PFX = ('ASPARM', 'ASARM', 'ASPA', 'APES', 'SPAE', 'ASOC', 'APAR', 'APER', 'SUPA', 'SUTP', 'GREDE', 'APRO')

PUBLIC_SUBUNITS = {'DGSFS', 'PROCURADURIA', 'SGSD', 'DGSF', 'SSGD', 'PROVINCIAS', 'DGPA', 'DGA', 'DGAAMI', 'DVPA', 'OAIPCS', 'METROPOLITANA', 'DGAC', 'DGAA'}

PUBLIC_AGENCIES = {'GORE', 'PRODUCE', 'FONDEPES', 'DIREPRO', 'CONGRESO', 'MINDEF', 'PCM', 'DEFENSORIA', 'MINAM', 'IMARPE', 'SANIPES', 'DICAPI', 'MUNICIPALIDAD'}

def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()

def clean_ws(s: str) -> str:
    s = unicodedata.normalize("NFC", str(s)).strip()
    if s.lower() in LITERAL_NULLS:
        return ""
    s = re.sub(r"[\r\n\t]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"^['`]+", "", s).strip()
    return s

def norm_ascii(s: str) -> str:
    s = clean_ws(s)
    if not s:
        return ""
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"\s+", " ", s.upper()).strip()
    return s

def norm_alpha(s: str) -> str:
    s = norm_ascii(s)
    s = re.sub(r"[^A-Z\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()

def seq_sim(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a, b).ratio()

def token_sim(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    ta, tb = set(a.split()), set(b.split())
    if not ta or not tb:
        return 0.0
    return float(np.mean([max(SequenceMatcher(None, w, v).ratio() for v in tb) for w in ta]))

def sanitize_email(val: str) -> str:
    v = clean_ws(val).lower().replace(" ", "")
    if not v or "@" not in v:
        return ""
    for cand in re.split(r"[;,|\s]+", v):
        cand = cand.strip(".'\"")
        cand = re.sub(r"@producce\.gob\.pe$", "@produce.gob.pe", cand)
        cand = re.sub(r"@g\.mail\.com\.?$", "@gmail.com", cand)
        cand = re.sub(r"@9mail(\.com)?$", "@gmail.com", cand)
        cand = re.sub(r"@gmail\.?$", "@gmail.com", cand)
        cand = re.sub(r"@hotm(ail)?\.?$", "@hotmail.com", cand)
        cand = re.sub(r"@fondepes\.org\.p\.?$", "@fondepes.gob.pe", cand)
        if EMAIL_RE.match(cand):
            return cand
    return ""

def sanitize_phone(val: str) -> str:
    digits = re.sub(r"\D", "", clean_ws(val))
    if PHONE_PE_RE.match(digits) and digits not in DUMMY_PHONES and not re.search(r"(\d)\1{5,}", digits):
        return digits
    return ""

def infer_reniec_ubigeo(text: str) -> str:
    t = norm_ascii(text)
    if not t:
        return ""
    for pat, code, _ in RENIEC_GEO_PATTERNS:
        if re.search(pat, t):
            return code
    return ""

def ubigeo_specificity(code: str) -> int:
    if not code or code == "NA":
        return 0
    if not code.endswith("00"):
        return 3  # District (DDPPDD)
    if not code.endswith("0000"):
        return 2  # Province (DDPP00)
    return 1

def expand_ospa_text(s: str) -> str:
    s = norm_ascii(s)
    if not s:
        return ""
    s = re.sub(r"[.,;:\"'`()/\-]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    reps = [
        (r"\bASOC\b|\bASOCIAC\b|\bAS\b|\bASO\b", "ASOCIACION"),
        (r"\bPESC\b|\bPESCAD\b|\bPESCAORES\b|\bPESCODORES\b|\bPESCADOES\b", "PESCADORES"),
        (r"\bART\b|\bARTES\b|\bARTESANAL\b", "ARTESANALES"),
        (r"\bARM\b|\bARMAD\b|\bAMADORES\b|\bAQMADORES\b", "ARMADORES"),
        (r"\bGREM\b|\bGRAMIO\b|\bEREMINO\b|\bG\s+REMIO\b", "GREMIO"),
        (r"\bSIND\b|\bSINDIC\b|\bSNRICATO\b", "SINDICATO"),
        (r"\bCOOP\b|\bCOOPERAT\b", "COOPERATIVA"),
        (r"\bPROD\b", "PRODUCTORES"),
        (r"\bPROP\b", "PROPIETARIOS"),
        (r"\bEMB\b", "EMBARCACIONES"),
        (r"\bNAC\b", "NACIONAL"),
        (r"\bREC\b", "RECURSOS"),
        (r"\bHIDROB\b", "HIDROBIOLOGICOS"),
        (r"\bCHD\b", "CONSUMO HUMANO DIRECTO"),
        (r"\bCH\b", "CONSUMO HUMANO"),
        (r"\bPTO\b", "PUERTO"),
        (r"\bCAL\b", "CALETA"),
        (r"\bDIST\b", "DISTRITO"),
        (r"\bPROV\b", "PROVINCIA"),
        (r"\bREG\b", "REGION"),
        (r"\bMACRO\s+SUR\b", "MACROSUR"),
        (r"\bEL\s+PURO\b|\bAL\s+NURO\b", "EL NURO"),
        (r"\bMORA\s+SARA\b", "MORRO SAMA"),
        (r"\bPANACHIQUE\b|\bRACACHIQUE\b", "PARACHIQUE"),
        (r"\bBOLICHO\b|\bBOLICHITO\b", "BOLICHITOS"),
    ]
    for pat, rep in reps:
        s = re.sub(pat, rep, s)
    return re.sub(r"\s+", " ", s).strip()

def classify_ospa_level(raw_norm: str, exp_norm: str) -> str:
    if "@" in raw_norm or re.match(r"^[\d\s\-./]+$", raw_norm) or len(re.sub(r"[^A-Z]", "", raw_norm)) < 3:
        return "NO_ES_OSPA_RUIDO"
    if raw_norm in REGIONS_PLACES or exp_norm in REGIONS_PLACES:
        return "NO_ES_OSPA_LUGAR_PURO"
    if raw_norm in GENERIC_ROLES or exp_norm in GENERIC_ROLES:
        return "NO_ES_OSPA_GENERICO"
    if PUBLIC_ENTITY_RE.search(exp_norm) or PUBLIC_ENTITY_RE.search(raw_norm):
        return "ENTIDAD_PUBLICA"
    if FEDERATION_RE.search(exp_norm) or FEDERATION_RE.search(raw_norm):
        return "FEDERACION_2DO_GRADO"
    return "OSPA_BASE"

def extract_acronym(exp_norm: str) -> str:
    toks = exp_norm.split()
    for t in toks:
        if t in KNOWN_ACRONYMS:
            return t
    if len(toks) == 1 and 4 <= len(toks[0]) <= 12 and toks[0].isalpha():
        t = toks[0]
        if t not in REGIONS_PLACES and t not in GENERIC_ROLES and t not in BOILERPLATE_STOP:
            if re.match(r"^(AS|AP|SP|SU|FE|CO|GR|SI|AA|AB|AT|AG|AC)[A-Z]{2,10}$", t):
                return t
    return ""

def distinctive_core(exp_norm: str) -> str:
    return " ".join(t for t in exp_norm.split() if t not in BOILERPLATE_STOP and len(t) >= 2)

def has_ocr_gibberish(s: str) -> bool:
    a = norm_alpha(s)
    if not a:
        return False
    return bool(re.search(r"([A-Z])\1\1", a) or re.search(r"[BCDFGHJKLMNPQRSTVWXYZ]{4,}", a))

def phase0_1_silver_base(df_raw: pd.DataFrame) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """Pone en cuarentena FILA_VACIA/ILEGIBLE y aplica higiene sintáctica + rescate entre campos."""
    q_mask = df_raw["observacion_visual"].isin(["FILA_VACIA", "ILEGIBLE"])
    quarantine = df_raw[q_mask].copy()
    quarantine["motivo_cuarentena"] = quarantine["observacion_visual"]

    df = df_raw[~q_mask].copy().reset_index(drop=True)

    text_cols = [
        "fecha_evento", "lugar_evento", "tema_evento", "numero_fila",
        "apellido_paterno", "apellido_materno", "nombres", "dni_final",
        "cargo", "organizacion_ospa", "institucion", "ubicacion", "correo", "celular_final"
    ]
    for col in text_cols:
        df[f"{col}_c"] = df[col].apply(clean_ws)

    # Purgar ruido de path-traversal/OCR en numero_fila
    df["numero_fila_c"] = df["numero_fila_c"].apply(
        lambda x: x if re.match(r"^[A-Za-z]?\d{1,4}$", x) else ""
    )

    # Rescatar correos y teléfonos filtrados entre columnas
    clean_emails, clean_phones = [], []
    for _, r in df.iterrows():
        em = sanitize_email(r["correo_c"])
        if not em:
            for src in ("institucion_c", "organizacion_ospa_c", "cargo_c", "ubicacion_c"):
                if "@" in r[src]:
                    em = sanitize_email(r[src])
                    if em:
                        break
        ph = sanitize_phone(r["celular_final_c"])
        if not ph:
            for src in ("correo_c", "ubicacion_c"):
                cand = sanitize_phone(r[src])
                if cand:
                    ph = cand
                    break
        clean_emails.append(em)
        clean_phones.append(ph)

    df["correo_limpio"] = clean_emails
    df["celular_limpio"] = clean_phones

    df["cargo_limpio"] = df["cargo_c"].apply(
        lambda x: "" if ("@" in x or re.match(r"^\d+$", x)) else norm_ascii(x)
    )
    df["institucion_limpia"] = df["institucion_c"].apply(
        lambda x: "" if ("@" in x or re.match(r"^\d+$", x)) else norm_ascii(x)
    )

    return df, quarantine

def phase2_build_hitl_eventos(df: pd.DataFrame) -> pd.DataFrame:
    ev_rows = []
    for eid, grp in df.groupby("event_id"):
        pages = sorted(grp["page"].astype(int).unique())
        fechas = [x for x in grp["fecha_evento_c"] if x]
        lugares = [x for x in grp["lugar_evento_c"] if x]
        temas = [x for x in grp["tema_evento_c"] if x]
        dnis = {x for x in grp["dni_final_c"] if DNI_8_RE.match(x)}
        ev_rows.append({
            "event_id": eid,
            "event_id_int": int(eid),
            "min_page": min(pages),
            "max_page": max(pages),
            "pages_list": pages,
            "n_filas": len(grp),
            "n_firmas": int((grp["tiene_firma"] == "True").sum()),
            "n_dni_ok": int((grp["dni_status"] == "OK_8_DIGITS").sum()),
            "fecha": fechas[0] if fechas else "",
            "lugar": lugares[0] if lugares else "",
            "tema": temas[0] if temas else "",
            "lugar_n": norm_ascii(lugares[0]) if lugares else "",
            "tema_n": norm_ascii(temas[0]) if temas else "",
            "dnis": dnis,
        })

    ev_df = pd.DataFrame(ev_rows).sort_values(["min_page", "event_id_int"]).reset_index(drop=True)
    parent = list(range(len(ev_df)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(i: int, j: int) -> None:
        ri, rj = find(i), find(j)
        if ri != rj:
            parent[rj] = ri

    corrupt_years = {"0202", "1857", "2006", "2016", "2020", "2028"}
    for i in range(len(ev_df)):
        for j in range(i + 1, len(ev_df)):
            a, b = ev_df.iloc[i], ev_df.iloc[j]
            page_gap = b["min_page"] - a["max_page"]
            if page_gap > 10:
                break
            s_lugar = seq_sim(a["lugar_n"], b["lugar_n"])
            s_tema = seq_sim(a["tema_n"], b["tema_n"])
            both_dates = len(a["fecha"]) == 10 and len(b["fecha"]) == 10
            same_md = both_dates and (a["fecha"][5:] == b["fecha"][5:])
            same_month = both_dates and (a["fecha"][5:7] == b["fecha"][5:7])
            has_corrupt = (a["fecha"][:4] in corrupt_years) or (b["fecha"][:4] in corrupt_years)

            if s_lugar >= 0.72 and s_tema >= 0.70 and (not both_dates or same_md or same_month or has_corrupt):
                union(i, j)
            elif page_gap <= 8 and len(a["tema_n"]) >= 15 and len(b["tema_n"]) >= 15 and s_tema >= 0.80:
                if not both_dates or same_md or same_month or has_corrupt:
                    union(i, j)
            elif page_gap <= 4 and both_dates and a["fecha"] == b["fecha"] and (
                (not b["lugar_n"] and not b["tema_n"]) or (not a["lugar_n"] and not a["tema_n"]) or s_lugar >= 0.75
            ):
                union(i, j)
            elif page_gap <= 6 and same_md and s_lugar >= 0.78 and (s_tema >= 0.55 or not a["tema_n"] or not b["tema_n"]):
                union(i, j)

    clusters = defaultdict(list)
    for i in range(len(ev_df)):
        clusters[find(i)].append(i)

    out_rows = []
    for idx_c, g in enumerate(sorted(clusters.values(), key=lambda x: ev_df.iloc[x[0]]["min_page"]), start=1):
        sub = ev_df.iloc[g]
        eids = sub["event_id"].tolist()
        all_pages = sorted(p for plist in sub["pages_list"] for p in plist)
        pag_str = f"{min(all_pages)}-{max(all_pages)}" if len(all_pages) > 1 else str(all_pages[0])

        fechas_raw = [x for x in sub["fecha"] if x]
        fechas_unicas = sorted(set(fechas_raw))
        valid_fechas = [f for f in fechas_raw if "2024-01-01" <= f <= "2026-12-31"]
        fecha_prop = Counter(valid_fechas).most_common(1)[0][0] if valid_fechas else "NA"

        lugares_clean = [x for x in sub["lugar"] if x]
        temas_clean = [x for x in sub["tema"] if x]
        lugar_prop = Counter(lugares_clean).most_common(1)[0][0] if lugares_clean else "NA"
        tema_prop = Counter(temas_clean).most_common(1)[0][0] if temas_clean else "NA"

        all_dnis = [d for s in sub["dnis"] for d in s]
        shared_dnis = len(all_dnis) - len(set(all_dnis))

        alertas = []
        if len(eids) > 1:
            alertas.append(f"FUSION_PROPUESTA({len(eids)}_event_ids)")
        if not fechas_raw:
            alertas.append("SIN_FECHA")
        elif not valid_fechas:
            alertas.append(f"ANIO_CORRUPTO({','.join(sorted(set(f[:4] for f in fechas_raw)))})")
        elif len(fechas_unicas) > 1:
            alertas.append(f"FECHAS_CONFLICTIVAS({','.join(fechas_unicas)})")
        if any("KIEV" in norm_ascii(x) or "UCRANIA" in norm_ascii(x) for x in lugares_clean):
            alertas.append("LUGAR_ALUCINADO_OCR")
        if not lugares_clean:
            alertas.append("SIN_LUGAR")
        if not temas_clean:
            alertas.append("SIN_TEMA")
        if shared_dnis > 0 and len(eids) > 1:
            alertas.append(f"DNIS_COMPARTIDOS_EN_GRUPO({shared_dnis})")

        req_rev = any(
            a.startswith(("FUSION_PROPUESTA", "ANIO_CORRUPTO", "FECHAS_CONFLICTIVAS", "LUGAR_ALUCINADO", "SIN_FECHA"))
            for a in alertas
        )
        out_rows.append({
            "evento_canonico_propuesto": f"EV_{idx_c:03d}",
            "requiere_revision": "SI" if req_rev else "NO",
            "event_ids_origen": " | ".join(eids),
            "n_event_ids": len(eids),
            "paginas": pag_str,
            "n_filas": int(sub["n_filas"].sum()),
            "n_firmas": int(sub["n_firmas"].sum()),
            "n_dni_ok": int(sub["n_dni_ok"].sum()),
            "fechas_detectadas": " | ".join(fechas_unicas) if fechas_unicas else "NA",
            "fecha_propuesta": fecha_prop,
            "lugares_detectados": " | ".join(dict.fromkeys(lugares_clean)) if lugares_clean else "NA",
            "lugar_propuesto": lugar_prop,
            "temas_detectados": " | ".join(dict.fromkeys(temas_clean)) if temas_clean else "NA",
            "tema_propuesto": tema_prop,
            "alerta": "; ".join(alertas) if alertas else "OK",
            "decision_humana": "",
        })

    out = pd.DataFrame(out_rows)
    prio = out["alerta"].apply(
        lambda a: 1 if "FUSION_PROPUESTA" in a else (2 if ("LUGAR_ALUCINADO" in a or "ANIO_CORRUPTO" in a) else (3 if "SIN_FECHA" in a else 4))
    )
    return out.assign(_p=prio).sort_values(["_p", "evento_canonico_propuesto"]).drop(columns=["_p"]).reset_index(drop=True)

def build_onomastic_lexicons(df: pd.DataFrame) -> Tuple[Set[str], Set[str]]:
    nom_t, ap_t, am_t = Counter(), Counter(), Counter()
    for _, r in df.iterrows():
        for t in norm_alpha(r["nombres_c"]).split():
            if len(t) > 1:
                nom_t[t] += 1
        for t in norm_alpha(r["apellido_paterno_c"]).split():
            if len(t) > 1:
                ap_t[t] += 1
        for t in norm_alpha(r["apellido_materno_c"]).split():
            if len(t) > 1:
                am_t[t] += 1
    emp_fn = {t for t, c in nom_t.items() if c >= 5 and c / (c + ap_t[t] + am_t[t]) >= 0.80}
    first_names = (emp_fn | EXTRA_FIRST_NAMES) - PERUVIAN_SURNAME_EXCEPTIONS
    surnames = {
        t for t in set(ap_t) | set(am_t)
        if (ap_t[t] + am_t[t]) >= 5 and (ap_t[t] + am_t[t]) / (ap_t[t] + am_t[t] + nom_t[t]) >= 0.85
    } - CONNECTORS
    return first_names, surnames

def detect_row_name_anomalies(r: pd.Series, first_names: Set[str], surnames: Set[str]) -> List[str]:
    ap, am, nom = r["apellido_paterno_c"], r["apellido_materno_c"], r["nombres_c"]
    if not ap and not am and not nom:
        return ["NOMBRE_AUSENTE"]
    anoms = []
    ap_t, am_t, nom_t = norm_alpha(ap).split(), norm_alpha(am).split(), norm_alpha(nom).split()

    if any(t in first_names for t in ap_t) or any(t in first_names for t in am_t):
        anoms.append("NOMBRE_EN_APELLIDO")
    if any(t in surnames for t in nom_t):
        anoms.append("APELLIDO_EN_NOMBRES")
    for fname, val, toks in (("AP", ap, ap_t), ("AM", am, am_t), ("NOM", nom, nom_t)):
        if not val:
            continue
        if re.search(r"\d", val):
            anoms.append(f"DIGITOS_EN_{fname}")
        if re.search(r"[@/\\#\$%\^&\*\(\)_=\+\[\]\{\}\|<>~]", val):
            anoms.append(f"SIMBOLOS_EN_{fname}")
        if any(t in NON_NAME_WORDS for t in toks):
            anoms.append(f"NO_NOMBRE_EN_{fname}")
    if len(ap) > 22 or len(am) > 22 or len(nom) > 30 or len(nom_t) >= 4 or "," in ap or "," in am or "," in nom:
        anoms.append("DESBORDAMIENTO_O_COMA")
    for toks in (ap_t, am_t, nom_t):
        if toks and (all(t in CONNECTORS for t in toks) or toks[-1] in {"DE", "DEL", "LA", "LOS", "LAS", "Y", "SAN", "SANTA", "VDA"}):
            anoms.append("APELLIDO_COMPUESTO_ROTO")
            break
    non_conn_ap = [t for t in ap_t if t not in CONNECTORS]
    if not am and len(non_conn_ap) >= 2 and (not ap_t or ap_t[0] not in CONNECTORS):
        anoms.append("DOS_APELLIDOS_EN_AP")
    elif not ap and (am or nom):
        anoms.append("AP_VACIO_CON_DATOS")
    ap_s, am_s, nom_s = " ".join(ap_t), " ".join(am_t), " ".join(nom_t)
    if (ap_s and nom_s and (ap_s == nom_s or (len(ap_s) >= 3 and ap_s in nom_t))) or (
        am_s and nom_s and (am_s == nom_s or (len(am_s) >= 3 and am_s in nom_t))
    ):
        anoms.append("TOKEN_DUPLICADO_AP_NOM")
    if len(ap.strip(". ")) == 1 or len(am.strip(". ")) == 1 or len(nom.strip(". ")) == 1:
        anoms.append("INICIAL_O_TRUNCADO")
    return sorted(set(anoms))

def assign_provisional_actors(df: pd.DataFrame, first_names: Set[str], surnames: Set[str]) -> pd.DataFrame:
    df = df.copy()
    df["row_anoms"] = df.apply(lambda r: detect_row_name_anomalies(r, first_names, surnames), axis=1)
    df["is_reliable_dni"] = (
        (df["dni_status"] == "OK_8_DIGITS")
        & (~df["dni_final_c"].isin(DUMMY_DNIS))
        & (df["dni_final_c"].str.match(DNI_8_RE))
    )
    df["is_mutated_dni"] = df["dni_status"].isin(["NEEDS_REVIEW_7_DIGITS", "NEEDS_REVIEW_9_DIGITS"])
    df["is_atypical_dni"] = df["dni_status"].str.startswith("NEEDS_REVIEW_") & (~df["is_mutated_dni"])
    df["is_dummy_dni"] = df["dni_final_c"].isin(DUMMY_DNIS)
    df["full_norm"] = (
        df["apellido_paterno_c"].apply(norm_alpha) + " "
        + df["apellido_materno_c"].apply(norm_alpha) + " "
        + df["nombres_c"].apply(norm_alpha)
    ).str.strip().str.replace(r"\s+", " ", regex=True)

    name_to_dni: Dict[str, str] = {}
    rel_sub = df[df["is_reliable_dni"] & (df["full_norm"].str.split().str.len() >= 2)]
    for fn, grp in rel_sub.groupby("full_norm"):
        u = grp["dni_final_c"].unique()
        if len(u) == 1:
            name_to_dni[fn] = u[0]

    rel_dni_set = set(df.loc[df["is_reliable_dni"], "dni_final_c"])
    keys, rescued = [], []
    for _, r in df.iterrows():
        if r["is_reliable_dni"]:
            keys.append(f"DNI_{r['dni_final_c']}"); rescued.append(False)
        elif r["is_mutated_dni"] and r["dni_final_c"]:
            keys.append(f"DNI_{r['dni_final_c']}" if r["dni_final_c"] in rel_dni_set else f"DNI_REV_{r['dni_final_c']}")
            rescued.append(False)
        elif r["is_atypical_dni"] and r["dni_final_c"]:
            keys.append(f"DNI_ATIP_{r['dni_final_c']}"); rescued.append(False)
        elif r["is_dummy_dni"]:
            keys.append(f"DUMMY_{r['row_id']}"); rescued.append(False)
        elif r["full_norm"] in name_to_dni:
            keys.append(f"DNI_{name_to_dni[r['full_norm']]}"); rescued.append(True)
        elif r["full_norm"]:
            keys.append(f"NOM_{r['full_norm'][:40]}"); rescued.append(False)
        else:
            keys.append(f"ROW_{r['row_id']}"); rescued.append(False)

    df["actor_key"] = keys
    df["sin_dni_rescatado"] = rescued
    return df

def smart_repair_name(ap: str, am: str, nom: str, anoms: List[str]) -> Tuple[str, str, str]:
    ap_u, am_u, nom_u = ap.upper().strip(), am.upper().strip(), nom.upper().strip()
    if norm_alpha(ap_u) in {"DE LA", "DE LOS", "DE LAS", "DEL", "DE", "LA", "SAN", "SANTA"} and am_u and nom_u:
        return f"{ap_u} {am_u}".strip(), "", nom_u
    if "DOS_APELLIDOS_EN_AP" in anoms and not am_u:
        toks = ap_u.split()
        if len(toks) == 2 and norm_alpha(toks[0]) not in CONNECTORS and norm_alpha(toks[1]) not in CONNECTORS:
            return toks[0], toks[1], nom_u
    if "TOKEN_DUPLICADO_AP_NOM" in anoms and norm_alpha(am_u) == norm_alpha(nom_u) and len(ap_u.split()) == 2:
        toks = ap_u.split()
        return toks[0], toks[1], nom_u
    return ap_u, am_u, nom_u

def phase3_build_hitl_actores(df: pd.DataFrame, first_names: Set[str], surnames: Set[str]) -> pd.DataFrame:
    rows = []
    for akey, grp in df.groupby("actor_key", sort=False):
        v_counter = Counter(
            f"AP:{r['apellido_paterno_c'].upper() or '-'} | AM:{r['apellido_materno_c'].upper() or '-'} | NOM:{r['nombres_c'].upper() or '-'}"
            for _, r in grp.iterrows()
        )
        variants_fmt = [f"{v} ({c}x)" if c > 1 else v for v, c in v_counter.most_common()]
        norm_tuples = list(dict.fromkeys(
            (norm_alpha(r["apellido_paterno_c"]), norm_alpha(r["apellido_materno_c"]), norm_alpha(r["nombres_c"]))
            for _, r in grp.iterrows()
            if norm_alpha(r["apellido_paterno_c"]) or norm_alpha(r["apellido_materno_c"]) or norm_alpha(r["nombres_c"])
        ))

        grp_anoms = set().union(*grp["row_anoms"])
        statuses = sorted(set(grp["dni_status"]))
        if any(s in {"NEEDS_REVIEW_7_DIGITS", "NEEDS_REVIEW_9_DIGITS"} for s in statuses):
            grp_anoms.add("DNI_MUTADO_POR_EXTRACTOR(7o9_DIG)")
        if any(s.startswith("NEEDS_REVIEW_") and s not in {"NEEDS_REVIEW_7_DIGITS", "NEEDS_REVIEW_9_DIGITS"} for s in statuses):
            grp_anoms.add("DNI_ATIPICO_LONGITUD")
        if grp["is_dummy_dni"].any():
            grp_anoms.add("DNI_DUMMY_ALUCINADO")
        if grp["sin_dni_rescatado"].any():
            grp_anoms.add("RESCATE_SIN_DNI_POR_NOMBRE_EXACTO")

        if len(norm_tuples) > 1:
            aps = {w for t in norm_tuples for w in t[0].split() if len(w) > 2}
            ams = {w for t in norm_tuples for w in t[1].split() if len(w) > 2}
            noms = {w for t in norm_tuples for w in t[2].split() if len(w) > 2}
            if (aps & ams) or (aps & noms) or (ams & noms):
                grp_anoms.add("INVERSION_ROLES_ENTRE_FILAS")
            clean_fulls = [f"{t[0]} {t[1]} {t[2]}".strip() for t in norm_tuples if len(f"{t[0]} {t[1]} {t[2]}".strip()) >= 6]
            if len(clean_fulls) >= 2:
                min_s = min(token_sim(clean_fulls[i], clean_fulls[j]) for i in range(len(clean_fulls)) for j in range(i + 1, len(clean_fulls)))
                grp_anoms.add("POSIBLE_COLISION_DNI_DISTINTAS_PERSONAS" if min_s < 0.40 else "VARIANTES_OCR_MISMO_DNI")
            else:
                grp_anoms.add("VARIANTES_OCR_MISMO_DNI")

        if not grp_anoms:
            continue

        tf_ap = Counter(norm_alpha(x) for x in grp["apellido_paterno_c"] if norm_alpha(x))
        tf_am = Counter(norm_alpha(x) for x in grp["apellido_materno_c"] if norm_alpha(x))
        tf_nom = Counter(norm_alpha(x) for x in grp["nombres_c"] if norm_alpha(x))
        ff = Counter(grp["full_norm"])

        def score_row(r: pd.Series) -> float:
            ap, am, nom = r["apellido_paterno_c"], r["apellido_materno_c"], r["nombres_c"]
            if not ap and not am and not nom:
                return -999.0
            anoms = r["row_anoms"]
            sc = ff[r["full_norm"]] * 25.0
            ap_n, am_n, nom_n = norm_alpha(ap), norm_alpha(am), norm_alpha(nom)
            sc += tf_ap[ap_n] * 8.0 + tf_am[am_n] * 8.0 + tf_nom[nom_n] * 6.0
            sc += 20.0 if r["estado_confianza"] == "VERIFICADO" else (6.0 if r["estado_confianza"] == "REVISION_SUGERIDA" else -20.0)
            sc += 10.0 if r["observacion_visual"] == "OK" else 0.0
            sc += (10.0 if ap else 0.0) + (10.0 if am else 0.0) + (10.0 if nom else 0.0)
            sc += 6.0 if any(t in surnames for t in ap_n.split()) else 0.0
            sc += 6.0 if any(t in surnames for t in am_n.split()) else 0.0
            sc += 6.0 if any(t in first_names for t in nom_n.split()) else 0.0
            if has_ocr_gibberish(ap) or has_ocr_gibberish(am) or has_ocr_gibberish(nom):
                sc -= 25.0
            for a in anoms:
                if a in {"DESBORDAMIENTO_O_COMA", "NOMBRE_AUSENTE"}: sc -= 80.0
                elif a.startswith(("DIGITOS_", "SIMBOLOS_", "NO_NOMBRE_")): sc -= 60.0
                elif a in {"NOMBRE_EN_APELLIDO", "APELLIDO_EN_NOMBRES", "TOKEN_DUPLICADO_AP_NOM", "APELLIDO_COMPUESTO_ROTO"}: sc -= 35.0
                elif a in {"DOS_APELLIDOS_EN_AP", "AP_VACIO_CON_DATOS"}: sc -= 18.0
                elif a == "INICIAL_O_TRUNCADO": sc -= 8.0
            if not anoms and not (has_ocr_gibberish(ap) or has_ocr_gibberish(am) or has_ocr_gibberish(nom)):
                sc += min(len(ap) + len(am) + len(nom), 40) * 0.15
            return sc

        best_row = grp.loc[grp.apply(score_row, axis=1).idxmax()]
        ap_p, am_p, nom_p = smart_repair_name(
            best_row["apellido_paterno_c"], best_row["apellido_materno_c"], best_row["nombres_c"], best_row["row_anoms"]
        )

        # Propuesta de DNI: solo DNI confiable por consenso (NUNCA len())
        rel_dnis = grp.loc[grp["is_reliable_dni"], "dni_final_c"].tolist()
        if rel_dnis:
            dni_prop = Counter(rel_dnis).most_common(1)[0][0]
        elif grp["is_dummy_dni"].any():
            dni_prop = "NA"
        else:
            ne = [x for x in grp["dni_final_c"] if x]
            dni_prop = ne[0] if ne else "NA"

        crit = {"POSIBLE_COLISION_DNI_DISTINTAS_PERSONAS", "DNI_MUTADO_POR_EXTRACTOR(7o9_DIG)", "DNI_ATIPICO_LONGITUD",
                "DNI_DUMMY_ALUCINADO", "DESBORDAMIENTO_O_COMA", "INVERSION_ROLES_ENTRE_FILAS", "NOMBRE_AUSENTE"}
        med = {"NOMBRE_EN_APELLIDO", "APELLIDO_EN_NOMBRES", "DOS_APELLIDOS_EN_AP", "APELLIDO_COMPUESTO_ROTO",
               "TOKEN_DUPLICADO_AP_NOM", "RESCATE_SIN_DNI_POR_NOMBRE_EXACTO", "VARIANTES_OCR_MISMO_DNI"}
        if (grp_anoms & crit) or any(a.startswith(("DIGITOS_", "SIMBOLOS_", "NO_NOMBRE_")) for a in grp_anoms):
            prio = "1_CRITICA"
        elif grp_anoms & med:
            prio = "2_MEDIA"
        else:
            prio = "3_BAJA"

        crudo_samples = list(dict.fromkeys(clean_ws(x)[:95] for x in grp["texto_crudo"] if clean_ws(x)))[:2]
        rows.append({
            "prioridad": prio,
            "actor_key": akey,
            "dni_propuesto": dni_prop,
            "dni_status_origen": " | ".join(statuses),
            "n_filas": len(grp),
            "row_ids": " | ".join(grp["row_id"].tolist()),
            "variantes_nombre_unificadas": " || ".join(variants_fmt),
            "ap_propuesto": ap_p or "NA",
            "am_propuesto": am_p or "NA",
            "nom_propuesto": nom_p or "NA",
            "tipo_anomalia": "; ".join(sorted(grp_anoms)),
            "texto_crudo_muestra": " || ".join(crudo_samples),
            "decision_humana": "",
        })

    return pd.DataFrame(rows).sort_values(["prioridad", "n_filas", "actor_key"], ascending=[True, False, True]).reset_index(drop=True)

def phase4_build_hitl_ospas(df: pd.DataFrame, ev_map: Dict[str, str]) -> pd.DataFrame:
    work = df.copy()
    work["evento_canonico"] = work["event_id"].map(ev_map).fillna(work["event_id"])
    work["ospa_norm"] = work["organizacion_ospa_c"].apply(norm_ascii)
    work["dni_ok"] = work["dni_final_c"].where(work["is_reliable_dni"], "")
    sub = work[work["ospa_norm"] != ""].copy()

    str_info = {}
    for raw_n, grp in sub.groupby("ospa_norm"):
        exp_n = expand_ospa_text(raw_n)
        lvl = classify_ospa_level(raw_n, exp_n)
        acro = extract_acronym(exp_n)
        core = distinctive_core(exp_n)
        ub_self = infer_reniec_ubigeo(raw_n) or infer_reniec_ubigeo(exp_n)
        member_ubs = [
            u for _, r in grp.iterrows()
            if (u := infer_reniec_ubigeo(r["ubicacion_c"]) or infer_reniec_ubigeo(r["institucion_c"]))
        ]
        ub_best = ub_self
        if not ub_best and member_ubs:
            member_ubs.sort(key=lambda c: (-ubigeo_specificity(c), -member_ubs.count(c)))
            ub_best = member_ubs[0]
        str_info[raw_n] = {
            "raw_norm": raw_n,
            "raw_display": grp["organizacion_ospa_c"].value_counts().index[0],
            "exp_norm": exp_n,
            "nivel": lvl,
            "acronym": acro,
            "core": core,
            "ubigeo": ub_best,
            "ub_self": ub_self,
            "dept": ub_best[:2] if ub_best else "",
            "n_filas": len(grp),
            "dnis": {x for x in grp["dni_ok"] if x},
            "evs": set(grp["evento_canonico"]),
        }

    keys = sorted(str_info.keys())
    parent = list(range(len(keys)))
    methods: Dict[int, Set[str]] = defaultdict(set)

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(i: int, j: int, m: str) -> None:
        ri, rj = find(i), find(j)
        if ri != rj:
            parent[rj] = ri
        methods[find(i)].add(m)

    # Capa 1A: Coincidencia exacta expandida
    exp_groups = defaultdict(list)
    for i, k in enumerate(keys):
        exp_groups[(str_info[k]["nivel"], str_info[k]["exp_norm"])].append(i)
    for idxs in exp_groups.values():
        for j in idxs[1:]:
            union(idxs[0], j, "EXPANSION_EXACTA")

    # Capa 1B: Coincidencia exacta de siglas
    acro_groups = defaultdict(list)
    for i, k in enumerate(keys):
        info = str_info[k]
        if not info["nivel"].startswith("NO_ES_OSPA") and info["acronym"]:
            acro_groups[(info["nivel"], info["acronym"])].append(i)
    for (_, acro), idxs in acro_groups.items():
        for j in idxs[1:]:
            union(idxs[0], j, f"SIGLA_EXACTA({acro})")

    # Capa 2: TF-IDF de n-gramas de caracteres controlado + coincidencia difusa de núcleo
    def geo_conflict(ia: dict, ib: dict) -> bool:
        if ia["dept"] and ib["dept"] and ia["dept"] != ib["dept"]:
            return True
        if (ia["ubigeo"] and ib["ubigeo"]
                and ubigeo_specificity(ia["ubigeo"]) == 3
                and ubigeo_specificity(ib["ubigeo"]) == 3
                and ia["ubigeo"] != ib["ubigeo"]):
            return True
        if ("NACIONAL" in ia["exp_norm"].split()) != ("NACIONAL" in ib["exp_norm"].split()) and (ia["ub_self"] or ib["ub_self"]):
            return True
        return False

    valid_idxs = [i for i, k in enumerate(keys) if not str_info[k]["nivel"].startswith("NO_ES_OSPA")]
    if len(valid_idxs) >= 2:
        X = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)).fit_transform([str_info[keys[i]]["exp_norm"] for i in valid_idxs])
        sim_mat = cosine_similarity(X)
        for a_pos, i in enumerate(valid_idxs):
            ia = str_info[keys[i]]
            for b_pos in np.where(sim_mat[a_pos] >= 0.62)[0]:
                if b_pos <= a_pos:
                    continue
                j = valid_idxs[b_pos]
                if find(i) == find(j):
                    continue
                ib = str_info[keys[j]]
                if ia["nivel"] != ib["nivel"] or geo_conflict(ia, ib):
                    continue
                if ia["acronym"] and ib["acronym"] and ia["acronym"] != ib["acronym"]:
                    continue
                cos_s = float(sim_mat[a_pos, b_pos])
                sf = seq_sim(ia["exp_norm"], ib["exp_norm"])
                sc = seq_sim(ia["core"], ib["core"]) if (ia["core"] and ib["core"]) else 0.0
                if (cos_s >= 0.78 and sf >= 0.80 and (not ia["core"] or not ib["core"] or sc >= 0.72)) or (
                    len(ia["core"]) >= 6 and len(ib["core"]) >= 6 and sc >= 0.84 and cos_s >= 0.62
                ):
                    union(i, j, "FUZZY_LEXICO")

    # Capa 3: Enlace de grafo DNI <-> OSPA (solo OSPA_BASE, requiere corroboración léxica/siglas)
    def acro_matches_initials(acro: str, full_text: str) -> bool:
        if not acro or len(acro) < 3 or len(full_text.split()) < 3:
            return False
        initials = "".join(w[0] for w in full_text.split() if w not in {"DE", "DEL", "LA", "LAS", "LOS", "Y", "E", "EN", "EL"})
        it = iter(initials)
        return all(c in it for c in acro[:min(len(acro), 5)])

    dni_to_idxs = defaultdict(set)
    for i in valid_idxs:
        if str_info[keys[i]]["nivel"] == "OSPA_BASE":
            for d in str_info[keys[i]]["dnis"]:
                dni_to_idxs[d].add(i)

    for idx_set in dni_to_idxs.values():
        ilist = sorted(idx_set)
        for x in range(len(ilist)):
            for y in range(x + 1, len(ilist)):
                i, j = ilist[x], ilist[y]
                if find(i) == find(j):
                    continue
                ia, ib = str_info[keys[i]], str_info[keys[j]]
                if geo_conflict(ia, ib):
                    continue
                if ia["acronym"] and ib["acronym"] and seq_sim(ia["acronym"], ib["acronym"]) < 0.80:
                    continue
                sf = seq_sim(ia["exp_norm"], ib["exp_norm"])
                sc = seq_sim(ia["core"], ib["core"]) if (ia["core"] and ib["core"]) else 0.0
                am = acro_matches_initials(ia["acronym"], ib["exp_norm"]) or acro_matches_initials(ib["acronym"], ia["exp_norm"])
                shared_root = bool({w for w in ia["core"].split() if len(w) >= 5} & {w for w in ib["core"].split() if len(w) >= 5})
                if am or sf >= 0.58 or sc >= 0.56 or (shared_root and sf >= 0.44):
                    union(i, j, "GRAFO_DNI")

    raw_clusters = defaultdict(list)
    for i in range(len(keys)):
        raw_clusters[find(i)].append(i)

    out_rows = []
    for root, idxs in raw_clusters.items():
        infos = [str_info[keys[i]] for i in idxs]
        nivel = Counter(x["nivel"] for x in infos).most_common(1)[0][0]
        total_filas = sum(x["n_filas"] for x in infos)
        all_dnis = sorted(set().union(*(x["dnis"] for x in infos)))
        all_evs = sorted(set().union(*(x["evs"] for x in infos)))

        acro_c = Counter()
        for x in infos:
            if x["acronym"]:
                acro_c[x["acronym"]] += x["n_filas"]
        sigla = acro_c.most_common(1)[0][0] if acro_c else ""

        def score_ospa_name(x: dict) -> float:
            s = x["exp_norm"]
            sc = x["n_filas"] * 5.0
            sc += 25.0 if len(s.split()) >= 3 else (10.0 if len(s.split()) == 2 else 0.0)
            sc -= 8.0 if re.search(r"\d", s) else 0.0
            sc -= 10.0 if len(s) > 120 else 0.0
            return sc + min(len(s), 85) * 0.15

        nombre_canon = max(infos, key=score_ospa_name)["exp_norm"]
        if sigla and sigla not in nombre_canon.split():
            nombre_canon = f"{sigla} - {nombre_canon}"

        ubs = [x["ubigeo"] for x in infos if x["ubigeo"]]
        if ubs:
            ubs.sort(key=lambda c: (-ubigeo_specificity(c), -ubs.count(c)))
            ub_final = ubs[0]
        else:
            ub_final = "NA"

        infos_s = sorted(infos, key=lambda x: (-x["n_filas"], x["raw_norm"]))
        variantes = " || ".join(f"{x['raw_display']} ({x['n_filas']}x)" if x["n_filas"] > 1 else x["raw_display"] for x in infos_s)
        m_list = sorted(methods.get(root, set()))
        req_rev = len(infos) > 1 or nivel.startswith("NO_ES_OSPA") or "GRAFO_DNI" in m_list or "FUZZY_LEXICO" in m_list

        out_rows.append({
            "requiere_revision": "SI" if req_rev else "NO",
            "nivel_propuesto": nivel,
            "sigla_propuesta": sigla or "NA",
            "nombre_canonico_propuesto": nombre_canon,
            "n_variantes": len(infos),
            "n_filas": total_filas,
            "n_eventos_estimados": len(all_evs),
            "ubigeo_reniec_inferido": ub_final,
            "metodo_clustering": "; ".join(m_list) if m_list else "UNICO",
            "dnis_respaldo": (" | ".join(all_dnis[:8]) + (f" (+{len(all_dnis) - 8})" if len(all_dnis) > 8 else "")) if all_dnis else "NA",
            "variantes_unificadas": variantes,
            "decision_humana": "",
        })

    out = pd.DataFrame(out_rows)
    grp_ord = out.apply(lambda r: 3 if r["nivel_propuesto"].startswith("NO_ES_OSPA") else (1 if r["n_variantes"] > 1 else 2), axis=1)
    out = out.assign(_g=grp_ord).sort_values(["_g", "n_filas", "n_variantes"], ascending=[True, False, False]).drop(columns=["_g"]).reset_index(drop=True)

    ids, c_r, c_d = [], 1, 1
    for _, r in out.iterrows():
        if r["nivel_propuesto"].startswith("NO_ES_OSPA"):
            ids.append(f"DESC_{c_d:03d}"); c_d += 1
        else:
            ids.append(f"OSPA_{c_r:04d}"); c_r += 1
    out.insert(0, "ospa_id_propuesto", ids)
    return out

def otsu_1d_threshold(values: np.ndarray) -> float:
    """Corte natural 1D de Otsu / Jenks (k=2) que maximiza la varianza entre clases."""
    vals = np.sort(values)
    uniq = np.unique(vals)
    if len(uniq) <= 1:
        return float(uniq[0]) if len(uniq) == 1 else 0.5
    best_t, best_var = float(np.median(vals)), -1.0
    n = len(vals)
    for t in uniq[:-1]:
        g1, g2 = vals[vals <= t], vals[vals > t]
        if len(g1) < max(3, int(0.05 * n)) or len(g2) < max(3, int(0.05 * n)):
            continue
        bvar = (len(g1) / n) * (len(g2) / n) * (g1.mean() - g2.mean()) ** 2
        if bvar > best_var:
            best_var, best_t = bvar, float(t)
    return best_t

def choose_longest_valid(series: pd.Series, max_len: int = 120) -> str:
    """Regla segura max(len(str)) aplicada SOLO a valores no vacíos prevalidados (nunca en DNI)."""
    cands = [v for v in series if v and v != "NA" and len(v) <= max_len]
    if not cands:
        return "NA"
    freq = Counter(cands)
    return max(freq.keys(), key=lambda x: (len(x), freq[x]))

def run_stage_gold(
    input_csv: Path,
    outdir: Path,
    use_temporal_decay: bool = False,
    half_life_days: float = 365.0,
) -> None:
    df_raw = pd.read_csv(input_csv, dtype=str, keep_default_na=False)
    df, quarantine = phase0_1_silver_base(df_raw)
    first_names, surnames = build_onomastic_lexicons(df)
    df = assign_provisional_actors(df, first_names, surnames)

    # Cargar tablas HITL revisadas
    val_ev = pd.read_csv(outdir / "validacion_eventos.csv", dtype=str, keep_default_na=False)
    val_act = pd.read_csv(outdir / "validacion_actores_ambiguos.csv", dtype=str, keep_default_na=False)
    val_ospa = pd.read_csv(outdir / "validacion_ospas.csv", dtype=str, keep_default_na=False)

    # --- 1. Aplicar HITL #1 -> dim_eventos ---
    raw_to_ev: Dict[str, str] = {}
    ev_meta_rows = []
    for _, r in val_ev.iterrows():
        dec = r["decision_humana"].strip().upper()
        eids = [x.strip() for x in r["event_ids_origen"].split("|") if x.strip()]
        if dec == "SEPARAR" and len(eids) > 1:
            for k, eid in enumerate(eids, start=1):
                cid = f"{r['evento_canonico_propuesto']}_{k}"
                raw_to_ev[eid] = cid
                sub_e = df[df["event_id"] == eid]
                ev_meta_rows.append({
                    "evento_canonico_id": cid,
                    "event_ids_origen": eid,
                    "paginas": ",".join(map(str, sorted(sub_e["page"].astype(int).unique()))),
                    "fecha_evento": sub_e["fecha_evento_c"].replace("", np.nan).dropna().iloc[0] if (sub_e["fecha_evento_c"] != "").any() else "NA",
                    "lugar_evento": sub_e["lugar_evento_c"].replace("", np.nan).dropna().iloc[0] if (sub_e["lugar_evento_c"] != "").any() else "NA",
                    "tema_evento": sub_e["tema_evento_c"].replace("", np.nan).dropna().iloc[0] if (sub_e["tema_evento_c"] != "").any() else "NA",
                    "flags_calidad": "SEPARADO_POR_HITL",
                })
        else:
            cid = r["evento_canonico_propuesto"].strip()
            for eid in eids:
                raw_to_ev[eid] = cid
            ev_meta_rows.append({
                "evento_canonico_id": cid,
                "event_ids_origen": " | ".join(eids),
                "paginas": r["paginas"],
                "fecha_evento": r["fecha_propuesta"] if r["fecha_propuesta"] else "NA",
                "lugar_evento": r["lugar_propuesto"] if r["lugar_propuesto"] else "NA",
                "tema_evento": r["tema_propuesto"] if r["tema_propuesto"] else "NA",
                "flags_calidad": r["alerta"],
            })

    df["evento_canonico_id"] = df["event_id"].map(raw_to_ev).fillna(df["event_id"])
    dim_eventos = pd.DataFrame(ev_meta_rows).drop_duplicates("evento_canonico_id").reset_index(drop=True)

    # --- 2. Aplicar HITL #2 -> anulaciones de actores y cuarentena ---
    actor_overrides = {}
    quarantine_actor_keys = set()
    for _, r in val_act.iterrows():
        dec = r["decision_humana"].strip().upper()
        if dec in {"CUARENTENA", "DESCARTAR", "RECHAZAR"}:
            quarantine_actor_keys.add(r["actor_key"])
            continue
        actor_overrides[r["actor_key"]] = {
            "dni": "" if r["dni_propuesto"] in {"", "NA"} else r["dni_propuesto"].strip(),
            "ap": "" if r["ap_propuesto"] in {"", "NA"} else r["ap_propuesto"].strip().upper(),
            "am": "" if r["am_propuesto"] in {"", "NA"} else r["am_propuesto"].strip().upper(),
            "nom": "" if r["nom_propuesto"] in {"", "NA"} else r["nom_propuesto"].strip().upper(),
        }

    if quarantine_actor_keys:
        q_extra = df[df["actor_key"].isin(quarantine_actor_keys)].copy()
        q_extra["motivo_cuarentena"] = "RECHAZADO_HITL_ACTORES"
        quarantine = pd.concat([quarantine, q_extra[quarantine.columns.intersection(q_extra.columns)]], ignore_index=True)
        df = df[~df["actor_key"].isin(quarantine_actor_keys)].copy().reset_index(drop=True)

    # --- 3. Aplicar HITL #3 -> mapeo OSPA y dim_ospas ---
    raw_ospa_to_id: Dict[str, str] = {}
    ospa_meta: Dict[str, dict] = {}
    for _, r in val_ospa.iterrows():
        oid = r["ospa_id_propuesto"].strip()
        lvl = r["nivel_propuesto"].strip()
        dec = r["decision_humana"].strip().upper()
        is_discard = lvl.startswith("NO_ES_OSPA") or dec in {"DESCARTAR", "NO_ES_OSPA"}
        for part in r["variantes_unificadas"].split(" || "):
            raw_v = re.sub(r"\s*\(\d+x\)$", "", part.strip())
            key_n = norm_ascii(raw_v)
            if not key_n:
                continue
            raw_ospa_to_id[key_n] = "" if is_discard else oid
        if not is_discard:
            ospa_meta[oid] = {
                "ospa_id": oid,
                "nombre_canonico": r["nombre_canonico_propuesto"].strip(),
                "sigla": r["sigla_propuesta"].strip() or "NA",
                "nivel_organizacional": lvl,
                "ubigeo_reniec": r["ubigeo_reniec_inferido"].strip() or "NA",
            }

    df["ospa_norm"] = df["organizacion_ospa_c"].apply(norm_ascii)
    df["ospa_id_declarada"] = df["ospa_norm"].map(raw_ospa_to_id).fillna("")

    # --- 4. Fase 5: Inferencia jerárquica de UBIGEO RENIEC (¡NUNCA desde lugar_evento!) ---
    def row_ubigeo(r: pd.Series) -> str:
        cands = [
            infer_reniec_ubigeo(r["ubicacion_c"]),
            ospa_meta.get(r["ospa_id_declarada"], {}).get("ubigeo_reniec", ""),
            infer_reniec_ubigeo(r["organizacion_ospa_c"]),
            infer_reniec_ubigeo(r["institucion_c"]),
            infer_reniec_ubigeo(r["cargo_c"]),
            infer_reniec_ubigeo(f"{r['apellido_paterno_c']} {r['apellido_materno_c']} {r['nombres_c']}"),
        ]
        valid = [c for c in cands if c and c != "NA"]
        return max(valid, key=ubigeo_specificity) if valid else "NA"

    df["ubigeo_row"] = df.apply(row_ubigeo, axis=1)

    actor_keys_sorted = sorted(df["actor_key"].unique())
    akey_to_id = {k: f"ACT_{i:04d}" for i, k in enumerate(actor_keys_sorted, start=1)}
    df["actor_id"] = df["actor_key"].map(akey_to_id)

    # --- 5. Materializar fact_asistencias y enriquecer dim_eventos / dim_ospas ---
    fact_asistencias = df[[
        "row_id", "actor_id", "evento_canonico_id", "ospa_id_declarada",
        "page", "numero_fila_c", "tiene_firma"
    ]].rename(columns={"numero_fila_c": "numero_fila"}).copy()
    fact_asistencias["ospa_id_declarada"] = fact_asistencias["ospa_id_declarada"].replace("", "NA")

    ev_counts = fact_asistencias.groupby("evento_canonico_id").agg(
        total_asistencias=("row_id", "count"),
        actores_unicos=("actor_id", "nunique"),
        total_firmas=("tiene_firma", lambda s: int((s == "True").sum())),
    ).reset_index()
    dim_eventos = dim_eventos.merge(ev_counts, on="evento_canonico_id", how="left").fillna(
        {"total_asistencias": 0, "actores_unicos": 0, "total_firmas": 0}
    )

    ospa_evs_map: Dict[str, Set[str]] = defaultdict(set)
    ospa_actors_map: Dict[str, Set[str]] = defaultdict(set)
    for _, r in df[df["ospa_id_declarada"] != ""].iterrows():
        oid = r["ospa_id_declarada"]
        ospa_evs_map[oid].add(r["evento_canonico_id"])
        ospa_actors_map[oid].add(r["actor_id"])

    dim_ospas_rows = []
    for oid, meta in sorted(ospa_meta.items()):
        evs = sorted(ospa_evs_map.get(oid, set()))
        if not evs:
            continue
        dim_ospas_rows.append({
            **meta,
            "eventos_ospa_total": len(evs),
            "ids_eventos_ospa": " | ".join(evs),
            "miembros_unicos": len(ospa_actors_map.get(oid, set())),
        })
    dim_ospas = pd.DataFrame(dim_ospas_rows).sort_values(["eventos_ospa_total", "miembros_unicos"], ascending=False).reset_index(drop=True)

    # --- 6. Fase 6: Consolidar dim_actores (max(len) seguro SOLO en campos limpios, NUNCA en DNI) ---
    ev_date_map = dict(zip(dim_eventos["evento_canonico_id"], dim_eventos["fecha_evento"]))
    parsed_dates = pd.to_datetime(dim_eventos["fecha_evento"], errors="coerce")
    ref_date = parsed_dates.max() if parsed_dates.notna().any() else pd.Timestamp.today()
    lam = np.log(2.0) / half_life_days

    def event_weight(ev_id: str) -> float:
        if not use_temporal_decay:
            return 1.0
        dt = pd.to_datetime(ev_date_map.get(ev_id, ""), errors="coerce")
        if pd.isna(dt):
            return 1.0
        delta_days = max(0.0, float((ref_date - dt).days))
        return float(np.exp(-lam * delta_days))

    actor_records = []
    for akey, grp in df.groupby("actor_key", sort=False):
        aid = akey_to_id[akey]
        ov = actor_overrides.get(akey)

        clean_name_rows = grp[grp["row_anoms"].apply(len) == 0]
        name_pool = clean_name_rows if len(clean_name_rows) > 0 else grp

        if ov:
            ap = ov["ap"] or "NA"
            am = ov["am"] or "NA"
            nom = ov["nom"] or "NA"
            dni = ov["dni"] or "NA"
        else:
            ap = choose_longest_valid(name_pool["apellido_paterno_c"].str.upper(), max_len=25)
            am = choose_longest_valid(name_pool["apellido_materno_c"].str.upper(), max_len=25)
            nom = choose_longest_valid(name_pool["nombres_c"].str.upper(), max_len=35)
            rel = grp.loc[grp["is_reliable_dni"], "dni_final_c"].tolist()
            dni = Counter(rel).most_common(1)[0][0] if rel else "NA"

        dni_conf = (
            "CONFIABLE" if (dni != "NA" and grp["is_reliable_dni"].any())
            else ("REVISADO_HITL" if (dni != "NA" and ov) else "SIN_DNI_O_PENDIENTE")
        )

        ospa_ids = [o for o in grp["ospa_id_declarada"] if o]
        base_ospas = [o for o in ospa_ids if ospa_meta.get(o, {}).get("nivel_organizacional") == "OSPA_BASE"]
        if base_ospas:
            ospa_main = Counter(base_ospas).most_common(1)[0][0]
        elif ospa_ids:
            ospa_main = Counter(ospa_ids).most_common(1)[0][0]
        else:
            ospa_main = "NA"
        ospa_sec = sorted(set(ospa_ids) - {ospa_main})

        ubs = [u for u in grp["ubigeo_row"] if u and u != "NA"]
        if ubs:
            ubs.sort(key=lambda c: (-ubigeo_specificity(c), -ubs.count(c)))
            ub_final = ubs[0]
        else:
            ub_final = "NA"

        cargo = choose_longest_valid(grp["cargo_limpio"], max_len=60)
        institucion = choose_longest_valid(grp["institucion_limpia"], max_len=80)
        correo = choose_longest_valid(grp["correo_limpio"], max_len=60)
        celular = choose_longest_valid(grp["celular_limpio"], max_len=9)

        ev_session_counts = grp.groupby("evento_canonico_id")["row_id"].count().to_dict()
        sorted_evs = sorted(ev_session_counts.keys())
        reuniones_obj = {
            "reuniones": {
                f"reunion{idx}": {"id_evento": eid, "asistencias": int(ev_session_counts[eid])}
                for idx, eid in enumerate(sorted_evs, start=1)
            }
        }

        actor_evs = set(sorted_evs)
        k_tot = len(actor_evs)
        k_tot_w = sum(event_weight(e) for e in actor_evs)
        if ospa_main != "NA" and ospa_main in ospa_evs_map:
            o_evs = ospa_evs_map[ospa_main]
            inter = actor_evs & o_evs
            missed = sorted(o_evs - actor_evs)
            k_o, n_o = len(inter), len(o_evs)
            k_o_w = sum(event_weight(e) for e in inter)
            n_o_w = sum(event_weight(e) for e in o_evs)
        else:
            k_o, n_o, k_o_w, n_o_w, missed = 0, 0, 0.0, 0.0, []

        actor_records.append({
            "actor_id": aid,
            "apellido_paterno": ap,
            "apellido_materno": am,
            "nombres": nom,
            "dni_final": dni,
            "dni_confiabilidad": dni_conf,
            "cargo": cargo,
            "ospa_id_principal": ospa_main,
            "ospas_secundarias": " | ".join(ospa_sec) if ospa_sec else "NA",
            "institucion": institucion,
            "ubigeo_reniec": ub_final,
            "correo": correo,
            "celular_final": celular,
            "reuniones": json.dumps(reuniones_obj, ensure_ascii=False),
            "_k_tot": k_tot,
            "_k_tot_w": k_tot_w,
            "_k_o": k_o,
            "_n_o": n_o,
            "_k_o_w": k_o_w,
            "_n_o_w": n_o_w,
            "_missed": missed,
        })

    dim_actores = pd.DataFrame(actor_records)

    # --- 7. Fase 7: Bayes empírico adaptativo + corte natural de Otsu para participatividad ---
    sub_eb = dim_actores[dim_actores["_n_o"] >= 2]
    p_bar = float(sub_eb["_k_o_w"].sum() / sub_eb["_n_o_w"].sum()) if len(sub_eb) > 0 and sub_eb["_n_o_w"].sum() > 0 else 0.30
    M = float(sub_eb["_n_o_w"].median()) if len(sub_eb) > 0 else 3.0
    alpha0, beta0 = p_bar * M, (1.0 - p_bar) * M

    p_eb = np.where(
        dim_actores["_n_o_w"] > 0,
        (dim_actores["_k_o_w"] + alpha0) / (dim_actores["_n_o_w"] + alpha0 + beta0),
        p_bar,
    )
    p99_k = max(float(np.percentile(dim_actores["_k_tot_w"], 99)), 2.0)
    intensity = np.clip(
        np.log1p(np.maximum(dim_actores["_k_tot_w"] - 1.0, 0.0)) / np.log1p(max(p99_k - 1.0, 1.0)),
        0.0,
        1.0,
    )
    scores = 0.60 * p_eb + 0.40 * intensity

    elig_mask = dim_actores["_k_tot"] >= 2
    tau = otsu_1d_threshold(scores[elig_mask]) if elig_mask.sum() >= 10 else 0.50

    part_jsons = []
    for i, r in dim_actores.iterrows():
        is_high = bool((r["_k_tot"] >= 2) and (scores[i] >= tau))
        has_ospa = r["ospa_id_principal"] != "NA" and r["_n_o"] > 0
        payload = {
            "alta_participacion": is_high,
            "score_participatividad": round(float(scores[i]), 3),
            "umbral_dinamico_aplicado": round(float(tau), 3),
            "eventos_asistidos_total": int(r["_k_tot"]),
            "ospa_id": r["ospa_id_principal"] if has_ospa else None,
            "eventos_ospa_asistidos": int(r["_k_o"]) if has_ospa else None,
            "eventos_ospa_no_asistidos": len(r["_missed"]) if has_ospa else None,
            "ids_eventos_ospa_no_asistidos": r["_missed"] if has_ospa else [],
            "tasa_ospa_cruda": round(r["_k_o"] / r["_n_o"], 3) if has_ospa else None,
            "tasa_ospa_bayesiana": round(float(p_eb[i]), 3) if has_ospa else None,
        }
        part_jsons.append(json.dumps(payload, ensure_ascii=False))

    dim_actores["participatividad"] = part_jsons
    dim_actores = dim_actores.drop(columns=["_k_tot", "_k_tot_w", "_k_o", "_n_o", "_k_o_w", "_n_o_w", "_missed"])

    dim_eventos.to_csv(outdir / "dim_eventos.csv", index=False, encoding="utf-8-sig")
    dim_ospas.to_csv(outdir / "dim_ospas.csv", index=False, encoding="utf-8-sig")
    dim_actores.to_csv(outdir / "dim_actores.csv", index=False, encoding="utf-8-sig")
    fact_asistencias.to_csv(outdir / "fact_asistencias.csv", index=False, encoding="utf-8-sig")
    quarantine.to_csv(outdir / "quarantine_registros.csv", index=False, encoding="utf-8-sig")

    high_cnt = sum(json.loads(x)["alta_participacion"] for x in dim_actores["participatividad"])
    print(f"[GOLD] Exported to {outdir}:")
    print(f"  dim_eventos.csv         : {len(dim_eventos):4d} rows")
    print(f"  dim_ospas.csv           : {len(dim_ospas):4d} rows")
    print(f"  dim_actores.csv         : {len(dim_actores):4d} rows (alta_participacion={high_cnt}, tau={tau:.3f}, p_bar={p_bar:.3f})")
    print(f"  fact_asistencias.csv    : {len(fact_asistencias):4d} rows")
    print(f"  quarantine_registros.csv: {len(quarantine):4d} rows")

def run_stage_hitl(input_csv: Path, outdir: Path) -> None:
    outdir.mkdir(parents=True, exist_ok=True)
    print(f"[BRONZE] Input: {input_csv} | SHA-256: {sha256_file(input_csv)[:16]}...")
    df_raw = pd.read_csv(input_csv, dtype=str, keep_default_na=False)
    df, quarantine = phase0_1_silver_base(df_raw)
    first_names, surnames = build_onomastic_lexicons(df)
    df = assign_provisional_actors(df, first_names, surnames)

    val_ev = phase2_build_hitl_eventos(df)
    ev_map = {
        eid.strip(): r["evento_canonico_propuesto"]
        for _, r in val_ev.iterrows()
        for eid in r["event_ids_origen"].split("|")
    }
    val_act = phase3_build_hitl_actores(df, first_names, surnames)
    val_ospa = phase4_build_hitl_ospas(df, ev_map)

    val_ev.to_csv(outdir / "validacion_eventos.csv", index=False, encoding="utf-8-sig")
    val_act.to_csv(outdir / "validacion_actores_ambiguos.csv", index=False, encoding="utf-8-sig")
    val_ospa.to_csv(outdir / "validacion_ospas.csv", index=False, encoding="utf-8-sig")
    quarantine.to_csv(outdir / "quarantine_inicial.csv", index=False, encoding="utf-8-sig")

    print(f"[HITL] Generated consolidated 1-row-per-entity validation CSVs in {outdir}:")
    print(f"  validacion_eventos.csv          : {len(val_ev):4d} rows")
    print(f"  validacion_actores_ambiguos.csv : {len(val_act):4d} rows")
    print(f"  validacion_ospas.csv            : {len(val_ospa):4d} rows")
    print(f"  quarantine_inicial.csv          : {len(quarantine):4d} rows")

def tokenize_name(s: str) -> list[str]:
    return re.findall(r"[A-Z0-9]+", norm_ascii(s))

def tok_str(s: str) -> str:
    return " ".join(tokenize_name(s))

def repair_basic(tok: str) -> str:
    if tok.isdigit():
        return tok
    if sum(c.isdigit() for c in tok) in (1, 2) and sum(c.isalpha() for c in tok) >= 2:
        return tok.translate(OCR_DIGIT_MAP)
    return tok

def make_ocr_sim(cost_dict: dict[tuple[str, str], float]):
    cache: dict[tuple[str, str], float] = {}

    def _sim(a: str, b: str) -> float:
        if a == b:
            return 1.0
        if not a or not b:
            return 0.0
        key = (a, b) if a < b else (b, a)
        if key in cache:
            return cache[key]
        m, n = len(a), len(b)
        if abs(m - n) / max(m, n) > 0.65:
            cache[key] = 0.0
            return 0.0
        prev = np.arange(n + 1, dtype=float)
        for i in range(1, m + 1):
            curr = np.empty(n + 1, dtype=float)
            curr[0] = i
            ca = a[i - 1]
            for j in range(1, n + 1):
                cb = b[j - 1]
                sc = 0.0 if ca == cb else cost_dict.get((ca, cb) if ca < cb else (cb, ca), 1.0)
                curr[j] = min(prev[j] + 1.0, curr[j - 1] + 1.0, prev[j - 1] + sc)
            prev = curr
        val = max(0.0, 1.0 - prev[n] / max(m, n))
        cache[key] = val
        return val

    return _sim

def pava_increasing(vals: list[float]) -> list[float]:
    """Pool-Adjacent-Violators Algorithm (regresión isotónica no decreciente)."""
    blocks = [[v, 1] for v in vals]
    i = 0
    while i < len(blocks) - 1:
        if blocks[i][0] > blocks[i + 1][0]:
            tw = blocks[i][1] + blocks[i + 1][1]
            avg = (blocks[i][0] * blocks[i][1] + blocks[i + 1][0] * blocks[i + 1][1]) / tw
            blocks[i] = [avg, tw]
            blocks.pop(i + 1)
            if i > 0:
                i -= 1
        else:
            i += 1
    out: list[float] = []
    for v, w in blocks:
        out.extend([v] * w)
    return out

def spanish_phonetic(w: str) -> str:
    w = re.sub(r"[^A-Z]", "", w)
    if not w:
        return ""
    w = w.replace("LL", "Y").replace("QU", "K").replace("CH", "X").replace("H", "")
    if not w:
        return ""
    w = re.sub(r"[SZ]", "C", w).replace("V", "B").replace("J", "G").replace("Y", "I").replace("W", "U")
    w = re.sub(r"([A-Z])\1+", r"\1", w)
    return (w[0] + re.sub(r"[AEIOU]", "", w[1:])) if w else ""

def sunat_ruc_valid(ruc11: str) -> bool:
    if not re.match(r"^(10|15|17|20)\d{9}$", ruc11):
        return False
    weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
    s = sum(int(d) * w for d, w in zip(ruc11[:10], weights))
    chk = 11 - (s % 11)
    if chk == 10:
        chk = 0
    elif chk == 11:
        chk = 1
    return int(ruc11[10]) == chk

def reniec_check_digit(dni8: str) -> tuple[str, str] | None:
    if not re.match(r"^\d{8}$", dni8):
        return None
    weights = [3, 2, 7, 6, 5, 4, 3, 2]
    s = sum(int(d) * w for d, w in zip(dni8, weights))
    idx = 0 if (s % 11 == 0) else (11 - (s % 11))
    num_table = ["6", "7", "8", "9", "0", "1", "1", "2", "3", "4", "5"]
    let_table = ["K", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J"]
    return num_table[idx % 11], let_table[idx % 11]

def run_structural_dni_audit(df: pd.DataFrame) -> None:
    print("\n=== 0. AUDITORÍA ESTRUCTURAL DE DNIs (7/9/10-17 DÍGITOS) ===")
    ok8_set = set(df.loc[df["dni_status"] == "OK_8_DIGITS", "dni_final"])

    sub9 = df[df["dni_status"] == "NEEDS_REVIEW_9_DIGITS"]
    reniec_hits = 0
    for _, r in sub9.iterrows():
        m9 = re.findall(r"\b\d{9}\b", r["texto_crudo"])
        if m9:
            chk = reniec_check_digit(m9[0][:8])
            if chk and m9[0][8] == chk[0]:
                reniec_hits += 1
    print(f"  NEEDS_REVIEW_9_DIGITS: {len(sub9)} filas | Coinciden con dígito verificador RENIEC Mod-11: {reniec_hits}/{len(sub9)}")

    sub7 = df[df["dni_status"] == "NEEDS_REVIEW_7_DIGITS"]
    pad0_hits, any_ins_hits = 0, 0
    for _, r in sub7.iterrows():
        d_fin = r["dni_final"]
        d7 = d_fin[1:] if len(d_fin) == 8 and d_fin.startswith("0") else d_fin
        if d_fin in ok8_set:
            pad0_hits += 1
        if any(d7[:p] + dig + d7[p:] in ok8_set for p in range(8) for dig in "0123456789"):
            any_ins_hits += 1
    print(f"  NEEDS_REVIEW_7_DIGITS: {len(sub7)} filas | Match por '0'+d7: {pad0_hits} | Match por 1-inserción cualquiera: {any_ins_hits}")

    sub_long = df[df["dni_final"].str.len() >= 10]
    print(f"  DNIs >=10 dígitos: {len(sub_long)} filas")
    for _, r in sub_long.iterrows():
        d = r["dni_final"]
        if len(d) == 11 and d.startswith("10"):
            print(f"    {r['row_id']} RUC-10 {d} -> SUNAT_mod11={sunat_ruc_valid(d)} -> DNI={d[2:10]}")
        elif len(d) == 11 and d.startswith("20"):
            print(f"    {r['row_id']} RUC-20 {d} -> SUNAT_mod11={sunat_ruc_valid(d)} (Persona Jurídica, NO es DNI)")
        elif len(d) in (16, 17) and d[8] == "9":
            print(f"    {r['row_id']} CONCAT-{len(d)} {d} -> DNI={d[:8]} + CEL={d[8:]}")

def learn_empirical_ocr_costs(df_w: pd.DataFrame) -> dict[tuple[str, str], float]:
    def align_pair_subs(a: str, b: str) -> list[tuple[str, str]]:
        m, n = len(a), len(b)
        dp = np.zeros((m + 1, n + 1), dtype=int)
        for i in range(m + 1):
            dp[i, 0] = i
        for j in range(n + 1):
            dp[0, j] = j
        for i in range(1, m + 1):
            for j in range(1, n + 1):
                c = 0 if a[i - 1] == b[j - 1] else 1
                dp[i, j] = min(dp[i - 1, j] + 1, dp[i, j - 1] + 1, dp[i - 1, j - 1] + c)
        if dp[m, n] == 0 or dp[m, n] / max(m, n) > 0.35:
            return []
        subs, i, j = [], m, n
        while i > 0 and j > 0:
            c = 0 if a[i - 1] == b[j - 1] else 1
            if dp[i, j] == dp[i - 1, j - 1] + c:
                if c == 1:
                    subs.append((a[i - 1], b[j - 1]) if a[i - 1] < b[j - 1] else (b[j - 1], a[i - 1]))
                i -= 1
                j -= 1
            elif dp[i, j] == dp[i - 1, j] + 1:
                i -= 1
            else:
                j -= 1
        return subs

    emp_cnt: Counter[tuple[str, str]] = Counter()
    for _, grp in df_w[df_w["dni_status"] == "OK_8_DIGITS"].groupby("dni_final"):
        if len(grp) < 2:
            continue
        for col in ("apellido_paterno", "apellido_materno", "nombres"):
            toks = sorted(set(t for s in grp[col] for t in tokenize_name(s) if len(t) >= 4 and t.isalpha()))
            for i in range(len(toks)):
                for j in range(i + 1, len(toks)):
                    for pr in align_pair_subs(toks[i], toks[j]):
                        emp_cnt[pr] += 1

    learned = dict(BASE_OCR_COST)
    for pair, cnt in emp_cnt.items():
        if cnt >= 2:
            prior = BASE_OCR_COST.get(pair, 1.0)
            emp_c = max(0.22, 0.72 - 0.14 * np.log1p(cnt))
            w_emp = cnt / (cnt + 3.0)
            learned[pair] = round((1.0 - w_emp) * prior + w_emp * emp_c, 3)

    print("\n=== MATRIZ OCR EMPÍRICA APRENDIDA (TOP 10 CONFUSIONES) ===")
    for pr, cnt in emp_cnt.most_common(10):
        print(f"  {pr[0]}<->{pr[1]}: count={cnt:3d} | prior={BASE_OCR_COST.get(pr, 1.0):.2f} -> learned={learned[pr]:.3f}")
    return learned

class BaseSemiMarkovParser:
    def __init__(self, comma_aware: bool = False):
        self.comma_aware = comma_aware
        self.sur_cnt: Counter[str] = Counter()
        self.nom_cnt: Counter[str] = Counter()
        self.sur_aff: Counter[tuple[str, int, str]] = Counter()
        self.nom_aff: Counter[tuple[str, int, str]] = Counter()

    def fit(self, df_ref: pd.DataFrame) -> None:
        for _, r in df_ref.iterrows():
            for t in tokenize_name(r["apellido_paterno"]) + tokenize_name(r["apellido_materno"]):
                if t not in PARTICLES and len(t) >= 2 and t.isalpha():
                    self.sur_cnt[t] += 1
                    for k in (2, 3, 4):
                        if len(t) >= k + 1:
                            self.sur_aff[("S", k, t[-k:])] += 1
                            self.sur_aff[("P", k, t[:k])] += 1
            for t in tokenize_name(r["nombres"]):
                if t not in PARTICLES and len(t) >= 2 and t.isalpha():
                    self.nom_cnt[t] += 1
                    for k in (2, 3, 4):
                        if len(t) >= k + 1:
                            self.nom_aff[("S", k, t[-k:])] += 1
                            self.nom_aff[("P", k, t[:k])] += 1
        self.tot_sur, self.tot_nom = sum(self.sur_cnt.values()), sum(self.nom_cnt.values())
        self.V = len(set(self.sur_cnt) | set(self.nom_cnt)) + 1
        self.tot_sa, self.tot_na = sum(self.sur_aff.values()) + 1, sum(self.nom_aff.values()) + 1
        self.Va = len(set(self.sur_aff) | set(self.nom_aff)) + 1

    def _is_noise(self, tok: str) -> bool:
        return tok.isdigit() or (tok in NOISE_LEX) or (len(tok) >= 6 and sum(c.isdigit() for c in tok) >= 3)

    def emit_score(self, tok: str, role: str) -> float:
        t = repair_basic(tok)
        if self._is_noise(tok):
            return -6.0
        if t in PARTICLES:
            return -0.2 if role in ("AP", "AM") else -1.8
        in_v = (self.sur_cnt[t] + self.nom_cnt[t]) > 0
        ps = (self.sur_cnt[t] + 0.3) / (self.tot_sur + 0.3 * self.V)
        pn = (self.nom_cnt[t] + 0.3) / (self.tot_nom + 0.3 * self.V)
        if not in_v and len(t) >= 4:
            llr = sum(
                wt * np.log(
                    ((self.sur_aff[(kd, k, t[-k:] if kd == "S" else t[:k])] + 0.4) / (self.tot_sa + 0.4 * self.Va))
                    / ((self.nom_aff[(kd, k, t[-k:] if kd == "S" else t[:k])] + 0.4) / (self.tot_na + 0.4 * self.Va))
                )
                for kd, k, wt in [("S", 4, 0.35), ("S", 3, 0.35), ("S", 2, 0.15), ("P", 3, 0.15)]
                if len(t) >= k + 1
            )
            return float(np.log(ps) + 0.9 * llr) if role in ("AP", "AM") else float(np.log(pn) - 0.9 * llr)
        return float(np.log(ps)) if role in ("AP", "AM") else float(np.log(pn))

    def seg_score(self, seg: list[str], role: str) -> float:
        if not seg:
            return -10.0
        sc = sum(self.emit_score(t, role) for t in seg)
        if role in ("AP", "AM"):
            if len(seg) == 1 and seg[0] in PARTICLES:
                sc -= 5.0
            elif len(seg) == 2:
                sc += 2.4 if (seg[0] in {"DE", "DEL", "LA", "LOS", "LAS", "SAN", "SANTA", "DA", "DO"} and seg[1] not in PARTICLES) else -3.8
            elif len(seg) == 3:
                if seg[0] == "DE" and seg[1] in {"LA", "LOS", "LAS"} and seg[2] not in PARTICLES:
                    sc += 3.2
                elif seg[:2] == ["VDA", "DE"]:
                    sc += 2.6
                else:
                    sc -= 7.0
            elif len(seg) > 3:
                sc -= 12.0
        else:
            sc += 0.2 if len(seg) == 1 else (0.3 if len(seg) == 2 else (-1.2 if len(seg) == 3 else -5.0))
            if seg[-1] in {"DE", "DEL", "LA", "LOS", "LAS", "Y"}:
                sc -= 4.5
        return sc

    def _clean_seq(self, toks: list[str]) -> list[str]:
        d: list[str] = []
        for t in toks:
            if not d or d[-1] != t:
                d.append(t)
        s, e = 0, len(d)
        while s < e and self._is_noise(d[s]):
            s += 1
        while e > s and self._is_noise(d[e - 1]):
            e -= 1
        return [repair_basic(t) for t in d[s:e]]

    def parse_raw(self, raw_str: str, page_lp: dict[str, float] | None = None):
        if page_lp is None:
            page_lp = {"AP_AM_NOM": 0.0, "NOM_AP_AM": 0.0}
        raw_n = norm_ascii(raw_str)
        if self.comma_aware and "," in raw_n:
            l_s, r_s = raw_n.split(",", 1)
            left = self._clean_seq(re.findall(r"[A-Z0-9]+", l_s))
            right = self._clean_seq(re.findall(r"[A-Z0-9]+", r_s))
            if left and right and len(left) <= 5 and len(right) <= 4:
                if len(left) == 1:
                    return left[0], "", " ".join(right), 0.96, "AP_AM_NOM"
                cands = [
                    (self.seg_score(left[:i], "AP") + self.seg_score(left[i:], "AM"), " ".join(left[:i]), " ".join(left[i:]))
                    for i in range(1, len(left))
                ]
                cands.sort(key=lambda x: -x[0])
                scs = np.array([c[0] for c in cands])
                probs = np.exp(scs - scs.max())
                probs /= probs.sum()
                return cands[0][1], cands[0][2], " ".join(right), float(max(0.85, probs[0])), "AP_AM_NOM"
        seq = self._clean_seq(re.findall(r"[A-Z0-9]+", raw_n))
        m = len(seq)
        if m == 0:
            return "", "", "", 0.0, "NONE"
        if m > 7:
            return "", "", "", 0.0, "OVERFLOW"
        if m == 1:
            return (seq[0], "", "", 0.5, "SINGLE") if self.emit_score(seq[0], "AP") >= self.emit_score(seq[0], "NOM") else ("", "", seq[0], 0.5, "SINGLE")
        if m == 2:
            sc1 = self.seg_score([seq[0]], "AP") + self.seg_score([seq[1]], "NOM") + page_lp["AP_AM_NOM"]
            sc2 = self.seg_score([seq[0]], "NOM") + self.seg_score([seq[1]], "AP") + page_lp["NOM_AP_AM"]
            p = float(1.0 / (1.0 + np.exp(-abs(sc1 - sc2))))
            return (seq[0], "", seq[1], p, "AP_AM_NOM") if sc1 >= sc2 else (seq[1], "", seq[0], p, "NOM_AP_AM")
        cands = []
        for i in range(1, min(4, m - 1)):
            for j in range(i + 1, min(i + 4, m)):
                cands.append((
                    self.seg_score(seq[:i], "AP") + self.seg_score(seq[i:j], "AM") + self.seg_score(seq[j:], "NOM") + page_lp["AP_AM_NOM"],
                    " ".join(seq[:i]), " ".join(seq[i:j]), " ".join(seq[j:]), "AP_AM_NOM",
                ))
        for i in range(1, m - 1):
            for j in range(i + 1, min(i + 4, m)):
                if m - j > 3:
                    continue
                cands.append((
                    self.seg_score(seq[:i], "NOM") + self.seg_score(seq[i:j], "AP") + self.seg_score(seq[j:], "AM") + page_lp["NOM_AP_AM"],
                    " ".join(seq[i:j]), " ".join(seq[j:]), " ".join(seq[:i]), "NOM_AP_AM",
                ))
        cands.sort(key=lambda x: -x[0])
        scs = np.array([c[0] for c in cands])
        probs = np.exp(scs - scs.max())
        probs /= probs.sum()
        return cands[0][1], cands[0][2], cands[0][3], float(probs[0]), cands[0][4]

class DiscriminativeSemiMarkovParser(BaseSemiMarkovParser):
    def __init__(self, C: float = 2.5):
        super().__init__(comma_aware=True)
        self.char_bg: Counter[str] = Counter()
        self.vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True, min_df=1)
        self.clf = LogisticRegression(C=C, max_iter=500, class_weight="balanced")
        self.pcache: dict[str, float] = {}

    def fit(self, df_ref: pd.DataFrame) -> None:
        X_t, y = [], []
        for _, r in df_ref.iterrows():
            for t in tokenize_name(r["apellido_paterno"]) + tokenize_name(r["apellido_materno"]):
                if t not in PARTICLES and len(t) >= 2 and t.isalpha():
                    self.sur_cnt[t] += 1
                    X_t.append(t)
                    y.append(1)
                    for k in range(len(t) - 1):
                        self.char_bg[t[k:k + 2]] += 1
            for t in tokenize_name(r["nombres"]):
                if t not in PARTICLES and len(t) >= 2 and t.isalpha():
                    self.nom_cnt[t] += 1
                    X_t.append(t)
                    y.append(0)
                    for k in range(len(t) - 1):
                        self.char_bg[t[k:k + 2]] += 1
        self.clf.fit(self.vec.fit_transform(X_t), y)
        self.pcache = {}

    def _smart_repair(self, tok: str) -> str:
        if tok.isdigit() or tok.isalpha():
            return tok
        if not (sum(c.isdigit() for c in tok) in (1, 2) and sum(c.isalpha() for c in tok) >= 2):
            return tok
        om = {"0": ["O"], "1": ["I", "L"], "3": ["E"], "4": ["A"], "5": ["S"], "6": ["E", "G"], "7": ["T"], "8": ["B"], "9": ["G"]}
        cands = [""]
        for ch in tok:
            cands = [p + r for p in cands for r in om[ch]] if ch in om else [p + ch for p in cands]
        return max(
            cands,
            key=lambda w: (1000 + self.sur_cnt[w] + self.nom_cnt[w])
            if (self.sur_cnt[w] + self.nom_cnt[w]) > 0
            else sum(np.log1p(self.char_bg[w[k:k + 2]]) for k in range(len(w) - 1)),
        )

    def _clean_seq(self, toks: list[str]) -> list[str]:
        d: list[str] = []
        for t in toks:
            if not d or d[-1] != t:
                d.append(t)
        s, e = 0, len(d)
        while s < e and self._is_noise(d[s]):
            s += 1
        while e > s and self._is_noise(d[e - 1]):
            e -= 1
        return [self._smart_repair(t) for t in d[s:e]]

    def emit_score(self, tok: str, role: str) -> float:
        t = self._smart_repair(tok)
        if self._is_noise(tok):
            return -6.0
        if t in PARTICLES:
            return -0.15 if role in ("AP", "AM") else -2.2
        if t not in self.pcache:
            p_c = float(self.clf.predict_proba(self.vec.transform([t]))[0, 1])
            cs, cn = self.sur_cnt[t], self.nom_cnt[t]
            ct = cs + cn
            wl = ct / (ct + 2.5)
            pl = (cs + 0.5) / (ct + 1.0) if ct > 0 else 0.5
            self.pcache[t] = float(np.clip(wl * pl + (1.0 - wl) * p_c, 0.01, 0.99))
        ps = self.pcache[t]
        return float(np.log(ps)) if role in ("AP", "AM") else float(np.log(1.0 - ps))

def run_benchmark_A1(clean_gold: pd.DataFrame) -> None:
    rng = np.random.RandomState(42)
    unique_pages = sorted(clean_gold["page"].unique())
    rng.shuffle(unique_pages)
    test_pages = set(unique_pages[: int(len(unique_pages) * 0.30)])
    train_pages = set(unique_pages[int(len(unique_pages) * 0.30) :])

    A1_train = clean_gold[clean_gold["page"].isin(train_pages)].copy().reset_index(drop=True)
    A1_test_clean = clean_gold[clean_gold["page"].isin(test_pages)].copy().reset_index(drop=True)

    noise_inj = ["PRESIDENTE", "SOCIO", "PESCADOR", "30843598", "TACNA", "LIMA"]
    digit_inj = {"O": "0", "I": "1", "E": "6", "S": "5", "A": "4", "T": "7", "B": "8"}
    page_style = {
        pg: ("AP_AM_NOM" if (u := rng.rand()) < 0.55 else ("NOM_AP_AM" if u < 0.85 else "COMMA_AP_AM_NOM"))
        for pg in sorted(test_pages)
    }

    rows = []
    for _, r in A1_test_clean.iterrows():
        ap, am, nom, pg = tok_str(r["apellido_paterno"]), tok_str(r["apellido_materno"]), tok_str(r["nombres"]), r["page"]
        st = page_style[pg]

        def maybe_dig(s: str) -> str:
            if rng.rand() < 0.12 and len(s) >= 4:
                chars = list(s)
                idxs = [k for k, ch in enumerate(chars) if ch in digit_inj]
                if idxs:
                    pos = rng.choice(idxs)
                    chars[pos] = digit_inj[chars[pos]]
                    return "".join(chars)
            return s

        ap_c, am_c, nom_c = maybe_dig(ap), maybe_dig(am), maybe_dig(nom)
        raw = f"{ap_c} {am_c} {nom_c}" if st == "AP_AM_NOM" else (f"{nom_c} {ap_c} {am_c}" if st == "NOM_AP_AM" else f"{ap_c} {am_c}, {nom_c}")
        if rng.rand() < 0.08:
            raw = raw + " " + raw.split()[-1]
        if rng.rand() < 0.10:
            nz = rng.choice(noise_inj)
            raw = (nz + " " + raw) if rng.rand() < 0.4 else (raw + " " + nz)
        rows.append({"page": pg, "style": st, "raw_input": raw, "true_ap": ap, "true_am": am, "true_nom": nom})

    test_df = pd.DataFrame(rows)
    print(f"\n=== 1. BENCHMARK A1: PARSEO ONOMÁSTICO (train={len(A1_train)}, holdout={len(test_df)} filas / {len(test_pages)} págs) ===")
    for lbl, pr in [
        ("Iter 0 (Baseline Semi-Markov)", BaseSemiMarkovParser(comma_aware=False)),
        ("Iter 1 (+Frontera Coma)", BaseSemiMarkovParser(comma_aware=True)),
        ("Iter 2 (+Discrim Char-Ngram LR + Context Digit)", DiscriminativeSemiMarkovParser(C=2.5)),
    ]:
        pr.fit(A1_train)
        pv = defaultdict(lambda: {"AP_AM_NOM": 1.0, "NOM_AP_AM": 1.0})
        for _, r in test_df.iterrows():
            _, _, _, c, tm = pr.parse_raw(r["raw_input"])
            if tm in ("AP_AM_NOM", "NOM_AP_AM") and c >= 0.65:
                pv[r["page"]][tm] += c
        ex = cok = ctot = 0
        cs, ies = [], []
        for _, r in test_df.iterrows():
            v = pv[r["page"]]
            tot = v["AP_AM_NOM"] + v["NOM_AP_AM"]
            lp = {"AP_AM_NOM": 1.5 * np.log(v["AP_AM_NOM"] / tot), "NOM_AP_AM": 1.5 * np.log(v["NOM_AP_AM"] / tot)}
            ap, am, nom, c, _ = pr.parse_raw(r["raw_input"], lp)
            ok = int(ap == r["true_ap"] and am == r["true_am"] and nom == r["true_nom"])
            ex += ok
            cs.append(c)
            ies.append(ok)
            if r["style"] == "COMMA_AP_AM_NOM":
                ctot += 1
                cok += ok
        cs_a, ies_a = np.array(cs), np.array(ies)
        sel = cs_a >= 0.85
        print(
            f"  {lbl:48s} | Exact={ex/len(test_df)*100:5.2f}% | Comma={cok/ctot*100:5.2f}% "
            f"| SelAcc(>=0.85)={ies_a[sel].mean()*100:5.2f}% (cov={sel.mean()*100:4.1f}%)"
        )

def solve_milp_cc(comp_nodes: list[int], adj: dict[int, dict[int, float]]) -> list[list[int]] | None:
    k = len(comp_nodes)
    if k <= 1:
        return [comp_nodes]
    if k == 2:
        u, v = comp_nodes
        return [[u, v]] if adj[u].get(v, 0.0) > 0 else [[u], [v]]
    pair_idx, c_obj, idx = {}, [], 0
    for a in range(k):
        for b in range(a + 1, k):
            pair_idx[(a, b)] = idx
            c_obj.append(adj[comp_nodes[a]].get(comp_nodes[b], 0.0))
            idx += 1
    rA, cA, vA, nc = [], [], [], 0
    for a in range(k):
        for b in range(a + 1, k):
            for c in range(b + 1, k):
                eab, eac, ebc = pair_idx[(a, b)], pair_idx[(a, c)], pair_idx[(b, c)]
                for p1, p2, p3 in [(eab, eac, ebc), (eac, eab, ebc), (ebc, eab, eac)]:
                    rA.extend([nc, nc, nc])
                    cA.extend([p1, p2, p3])
                    vA.extend([1.0, -1.0, -1.0])
                    nc += 1
    res = milp(
        c=np.array(c_obj),
        integrality=np.ones(idx),
        bounds=Bounds(0, 1),
        constraints=LinearConstraint(csc_matrix((vA, (rA, cA)), shape=(nc, idx)), -np.inf, 0.0),
    )
    if not res.success:
        return None
    xs = np.round(res.x).astype(int)
    par = list(range(k))

    def fnd(z: int) -> int:
        while par[z] != z:
            par[z] = par[par[z]]
            z = par[z]
        return z

    for (a, b), vi in pair_idx.items():
        if xs[vi] == 0:
            ra, rb = fnd(a), fnd(b)
            if ra != rb:
                par[rb] = ra
    grps = defaultdict(list)
    for a in range(k):
        grps[fnd(a)].append(comp_nodes[a])
    return list(grps.values())

def greedy_cc(N: int, adj: dict[int, dict[int, float]]) -> list[int]:
    cl = list(range(N))
    mem = {i: {i} for i in range(N)}
    nxt = N
    nodes = sorted(range(N), key=lambda u: sum(w for w in adj[u].values() if w > 0), reverse=True)
    for _ in range(15):
        mv = False
        for u in nodes:
            if not adj[u]:
                continue
            cur = cl[u]
            cands = {cur} | {cl[v] for v, w in adj[u].items() if w > 0}
            cg = sum(adj[u].get(v, 0.0) for v in mem[cur] if v != u)
            bc, bg = (cur, cg) if cg >= 0 else (-1, 0.0)
            for c in cands:
                if c == cur:
                    continue
                g = sum(adj[u].get(v, 0.0) for v in mem[c] if v != u)
                if g > bg + 1e-9:
                    bg, bc = g, c
            if bc != cur:
                mem[cur].remove(u)
                if not mem[cur]:
                    del mem[cur]
                if bc == -1:
                    bc = nxt
                    nxt += 1
                    mem[bc] = {u}
                else:
                    mem[bc].add(u)
                cl[u] = bc
                mv = True
        if not mv:
            break
    return cl

def exact_cc(N: int, adj: dict[int, dict[int, float]], milp_limit: int = 24) -> list[int]:
    vis = [False] * N
    cl = [-1] * N
    cid = 0
    for i in range(N):
        if vis[i]:
            continue
        comp, q = [], [i]
        vis[i] = True
        while q:
            u = q.pop()
            comp.append(u)
            for v, w in adj[u].items():
                if w > 0 and not vis[v]:
                    vis[v] = True
                    q.append(v)
        if len(comp) == 1:
            cl[comp[0]] = cid
            cid += 1
            continue
        if len(comp) <= milp_limit:
            parts = solve_milp_cc(comp, adj)
            if parts is not None:
                for pt in parts:
                    for u in pt:
                        cl[u] = cid
                    cid += 1
                continue
        sidx = {u: k for k, u in enumerate(comp)}
        sadj: dict[int, dict[int, float]] = defaultdict(dict)
        for u in comp:
            for v, w in adj[u].items():
                if v in sidx:
                    sadj[sidx[u]][sidx[v]] = w
        scl = greedy_cc(len(comp), sadj)
        mp: dict[int, int] = {}
        for k, u in enumerate(comp):
            if scl[k] not in mp:
                mp[scl[k]] = cid
                cid += 1
            cl[u] = mp[scl[k]]
    return cl

def run_benchmark_A2(clean_gold: pd.DataFrame, sim_fn) -> None:
    rng = np.random.RandomState(42)
    rep_dnis = clean_gold["dni_final"].value_counts()
    rep_set = set(rep_dnis[rep_dnis >= 2].index)
    singles = clean_gold[~clean_gold["dni_final"].isin(rep_set)].sample(n=160, random_state=42)
    base = pd.concat([clean_gold[clean_gold["dni_final"].isin(rep_set)], singles], ignore_index=True)

    ocr_subs = [("A", "O"), ("E", "C"), ("I", "L"), ("M", "N"), ("N", "R"), ("S", "Z"), ("B", "V"), ("G", "Q"), ("U", "O")]
    rep_list = sorted(rep_set)
    rows = []
    for _, r in base.iterrows():
        tid = r["dni_final"]
        is_rep = tid in rep_set
        ap, am, nom = tok_str(r["apellido_paterno"]), tok_str(r["apellido_materno"]), tok_str(r["nombres"])
        dni, st, inj = r["dni_final"], "OK_8_DIGITS", "CLEAN"
        cel, mail, ospa = r["celular_final"].strip(), r["correo"].strip().lower(), norm_ascii(r["organizacion_ospa"])
        if is_rep and rng.rand() < 0.45:
            u = rng.rand()
            if u < 0.35:
                dni, st, inj = "", "EMPTY", "MISSING_DNI"
            elif u < 0.60:
                pos = rng.randint(0, 8)
                dni = dni[:pos] + str((int(dni[pos]) + rng.randint(1, 9)) % 10) + dni[pos + 1 :]
                inj = "TYPO_1DIG"
            elif u < 0.80:
                pos = rng.randint(0, 8)
                dni, st, inj = "0" + (dni[:pos] + dni[pos + 1 :]), "NEEDS_REVIEW_7_DIGITS", "DROP_7DIG"
            else:
                pos = rng.randint(0, 8)
                dni, st, inj = (dni[:pos] + dni[pos] + dni[pos:])[:8], "NEEDS_REVIEW_9_DIGITS", "STUTTER_9DIG"
            if rng.rand() < 0.45:
                for oc, nc in ocr_subs:
                    if oc in ap and rng.rand() < 0.35:
                        ap = ap.replace(oc, nc, 1)
                        break
                if rng.rand() < 0.35:
                    ap, nom = nom, ap
        elif (not is_rep) and rng.rand() < 0.15:
            dni, st, inj = rng.choice(rep_list), "OK_8_DIGITS", "COLLISION"
        rows.append({
            "true_entity": tid, "inj_type": inj, "dni_c": dni, "dni_status": st,
            "full_name": f"{ap} {am} {nom}".strip(), "cel_c": cel, "mail_c": mail, "ospa_c": ospa,
        })
    data = pd.DataFrame(rows)
    N = len(data)
    df_tok = Counter(t for fn in data["full_name"] for t in set(fn.split()) if len(t) >= 2)
    NIDF = {t: float(np.log((N + 1.0) / (c + 1.0)) + 1.0) for t, c in df_tok.items()}
    MN = max(NIDF.values())

    def eval_cfg(label: str, use_lev1: bool, use_hung: bool, use_milp: bool, use_phon: bool):
        t0 = time.time()

        def name_sim(s1: str, s2: str) -> float:
            t1 = [w for w in s1.split() if len(w) >= 2 and w not in PARTICLES]
            t2 = [w for w in s2.split() if len(w) >= 2 and w not in PARTICLES]
            if not t1 or not t2:
                return 0.0
            w1 = np.array([NIDF.get(w, MN) for w in t1])
            w2 = np.array([NIDF.get(w, MN) for w in t2])
            if use_hung:
                S = np.array([[sim_fn(a, b) for b in t2] for a in t1])
                ri, ci = linear_sum_assignment(-(S * np.minimum(w1[:, None], w2[None, :])))
                ms, mw = S[ri, ci], np.minimum(w1[ri], w2[ci])
                sc = float(np.sum(mw * ms) / (0.5 * (w1.sum() + w2.sum())))
                rm = float(np.sum(mw * ms) / min(w1.sum(), w2.sum()))
                return (0.50 * sc) if (min(len(t1), len(t2)) >= 2 and int((ms >= 0.72).sum()) < 2) else (0.55 * sc + 0.45 * rm)
            m1 = np.array([max(sim_fn(a, b) for b in t2) for a in t1])
            m2 = np.array([max(sim_fn(b, a) for a in t1) for b in t2])
            r1, r2 = float(np.sum(w1 * m1) / np.sum(w1)), float(np.sum(w2 * m2) / np.sum(w2))
            if min(len(t1), len(t2)) >= 2 and min(int((m1 >= 0.72).sum()), int((m2 >= 0.72).sum())) < 2:
                return 0.55 * min(r1, r2)
            return 0.45 * min(r1, r2) + 0.55 * max(r1, r2)

        cand: set[tuple[int, int]] = set()
        dni_blk = defaultdict(list)
        for i, r in data.iterrows():
            d, st = r["dni_c"], r["dni_status"]
            if len(d) != 8:
                continue
            dni_blk[("EX", d)].append(i)
            for p in range(8):
                dni_blk[("H1", p, d[:p] + "*" + d[p + 1 :])].append(i)
            if use_lev1:
                for p in range(8):
                    dni_blk[("DEL7", d[:p] + d[p + 1 :])].append(i)
                if st == "NEEDS_REVIEW_7_DIGITS" and d.startswith("0"):
                    dni_blk[("DEL7", d[1:])].append(i)
                if st == "NEEDS_REVIEW_9_DIGITS":
                    for p in range(8):
                        dni_blk[("PFX7", d[:p] + d[p + 1 :])].append(i)
                dni_blk[("PFX7", d[:7])].append(i)
            else:
                dni_blk[("S7L", d[1:])].append(i)
                dni_blk[("S7R", d[:-1])].append(i)
        for idxs in dni_blk.values():
            if 1 < len(idxs) <= 50:
                for a in range(len(idxs)):
                    for b in range(a + 1, len(idxs)):
                        cand.add((min(idxs[a], idxs[b]), max(idxs[a], idxs[b])))

        cel_blk = defaultdict(list)
        for i, c in enumerate(data["cel_c"]):
            if re.match(r"^9\d{8}$", c):
                cel_blk[c].append(i)
        for idxs in cel_blk.values():
            if 1 < len(idxs) <= 40:
                for a in range(len(idxs)):
                    for b in range(a + 1, len(idxs)):
                        cand.add((min(idxs[a], idxs[b]), max(idxs[a], idxs[b])))

        tok_blk = defaultdict(list)
        for i, fn in enumerate(data["full_name"]):
            toks = sorted(set(t for t in fn.split() if len(t) >= 3 and t not in PARTICLES))
            for t in toks:
                if len(t) >= 4:
                    tok_blk[("TOK", t)].append(i)
                if use_phon:
                    ph = spanish_phonetic(t)
                    if len(ph) >= 3:
                        tok_blk[("PH", ph)].append(i)
            if use_phon:
                for a in range(len(toks)):
                    for b in range(a + 1, len(toks)):
                        p1, p2 = spanish_phonetic(toks[a]), spanish_phonetic(toks[b])
                        if p1 and p2:
                            tok_blk[("BI", p1, p2)].append(i)
        for k, idxs in tok_blk.items():
            lim = 30 if k[0] in ("TOK", "PH") else 20
            if 1 < len(idxs) <= lim:
                for a in range(len(idxs)):
                    for b in range(a + 1, len(idxs)):
                        cand.add((min(idxs[a], idxs[b]), max(idxs[a], idxs[b])))

        def dni_lvl(d1: str, st1: str, d2: str, st2: str) -> int:
            if not d1 or not d2:
                return -1
            if d1 == d2:
                return 3
            if len(d1) == 8 and len(d2) == 8:
                diffs = sum(a != b for a, b in zip(d1, d2))
                if diffs == 1:
                    return 2
                if use_lev1:
                    if st1 == "NEEDS_REVIEW_7_DIGITS" and d1.startswith("0") and any(d2[:p] + d2[p + 1 :] == d1[1:] for p in range(8)):
                        return 2
                    if st2 == "NEEDS_REVIEW_7_DIGITS" and d2.startswith("0") and any(d1[:p] + d1[p + 1 :] == d2[1:] for p in range(8)):
                        return 2
                    if st1 == "NEEDS_REVIEW_9_DIGITS" and any(d1[:p] + d1[p + 1 :] == d2[:7] for p in range(8)):
                        return 2
                    if st2 == "NEEDS_REVIEW_9_DIGITS" and any(d2[:p] + d2[p + 1 :] == d1[:7] for p in range(8)):
                        return 2
                if diffs == 2:
                    return 1
            return 0

        dnis, sts, fns, cels, mails, ospas = (
            data["dni_c"].values, data["dni_status"].values, data["full_name"].values,
            data["cel_c"].values, data["mail_c"].values, data["ospa_c"].values,
        )
        rows_g = []
        for i, j in sorted(cand):
            dl = dni_lvl(dnis[i], sts[i], dnis[j], sts[j])
            ns = name_sim(fns[i], fns[j]) if (fns[i] and fns[j]) else -1.0
            nl = -1 if ns < 0 else (3 if ns >= 0.85 else (2 if ns >= 0.65 else (1 if ns >= 0.45 else 0)))
            pl = -1 if not (re.match(r"^9\d{8}$", cels[i]) and re.match(r"^9\d{8}$", cels[j])) else (2 if cels[i] == cels[j] else (1 if sum(a != b for a, b in zip(cels[i], cels[j])) == 1 else 0))
            el = -1 if ("@" not in mails[i] or "@" not in mails[j]) else (2 if mails[i] == mails[j] else 0)
            ol = (1 if sim_fn(ospas[i], ospas[j]) >= 0.68 else 0) if (ospas[i] and ospas[j]) else -1
            rows_g.append((i, j, dl, nl, pl, el, ol, ns))
        gdf = pd.DataFrame(rows_g, columns=["i", "j", "dni_lvl", "nom_lvl", "cel_lvl", "mail_lvl", "ospa_lvl", "nom_sim"])

        cols_em = ["dni_lvl", "nom_lvl", "cel_lvl", "mail_lvl", "ospa_lvl"]
        p = np.where((gdf["dni_lvl"] >= 2) & ((gdf["nom_lvl"] >= 2) | (gdf["nom_lvl"] == -1)), 0.90, np.where((gdf["dni_lvl"] == -1) & (gdf["nom_lvl"] == 3), 0.75, 0.03)).astype(float)
        doms = {c: sorted(v for v in gdf[c].unique() if v != -1) for c in cols_em}
        for _ in range(25):
            pi = float(np.clip(p.mean(), 0.005, 0.45))
            lo = np.full(len(gdf), np.log(pi / (1.0 - pi)))
            for c in cols_em:
                vals = gdf[c].values
                obs = vals != -1
                K = len(doms[c])
                op, oq = p[obs].sum() + 0.5 * K, (1.0 - p[obs]).sum() + 0.5 * K
                iso = pava_increasing([np.log(((p[vals == v].sum() + 0.5) / op) / (((1.0 - p[vals == v]).sum() + 0.5) / oq)) for v in doms[c]])
                for v, lv in zip(doms[c], iso):
                    lo[vals == v] += lv
            p = 1.0 / (1.0 + np.exp(-np.clip(lo, -25.0, 25.0)))
        gdf["llr"] = lo

        adj: dict[int, dict[int, float]] = defaultdict(dict)
        for _, r in gdf.iterrows():
            i, j = int(r["i"]), int(r["j"])
            w = float(r["llr"]) - 1.0
            if r["nom_sim"] >= 0 and r["nom_sim"] < 0.42 and r["mail_lvl"] <= 0:
                w = min(w, -10.0)
            both_ok = sts[i] == "OK_8_DIGITS" and sts[j] == "OK_8_DIGITS"
            if r["dni_lvl"] == 0 and both_ok and not (r["cel_lvl"] == 2 and r["nom_sim"] >= 0.90):
                w = min(w, -10.0)
            if abs(w) > 0.05:
                adj[i][j] = adj[j][i] = w

        cl = exact_cc(N, adj) if use_milp else greedy_cc(N, adj)
        te = data["true_entity"].values
        tp = fp = fn = 0
        for i in range(N):
            for j in range(i + 1, N):
                st_t, st_p = (te[i] == te[j]), (cl[i] == cl[j])
                if st_t and st_p:
                    tp += 1
                elif (not st_t) and st_p:
                    fp += 1
                elif st_t and (not st_p):
                    fn += 1
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = 2 * prec * rec / (prec + rec) if (prec + rec) else 0.0
        b_p = [len({j for j in range(N) if cl[j] == cl[i]} & {j for j in range(N) if te[j] == te[i]}) / len({j for j in range(N) if cl[j] == cl[i]}) for i in range(N)]
        b_r = [len({j for j in range(N) if cl[j] == cl[i]} & {j for j in range(N) if te[j] == te[i]}) / len({j for j in range(N) if te[j] == te[i]}) for i in range(N)]
        bf1 = 2 * np.mean(b_p) * np.mean(b_r) / (np.mean(b_p) + np.mean(b_r))
        coll_i = data.index[data["inj_type"] == "COLLISION"].tolist()
        coll_ok = sum(all(te[j] == te[ci] for j in range(N) if j != ci and cl[j] == cl[ci]) for ci in coll_i) / len(coll_i)
        mut_i = data.index[data["inj_type"].isin(["DROP_7DIG", "STUTTER_9DIG"])].tolist()
        mut_ok = sum(any(j != mi and cl[j] == cl[mi] and te[j] == te[mi] for j in range(N)) for mi in mut_i) / len(mut_i)
        print(
            f"  {label:44s} | P={prec*100:5.2f}% R={rec*100:5.2f}% F1={f1*100:5.2f}% "
            f"| B3-F1={bf1*100:5.2f}% | 7/9-Rec={mut_ok*100:5.1f}% | Coll={coll_ok*100:5.1f}% ({time.time()-t0:.1f}s)"
        )

    print(f"\n=== 2. BENCHMARK A2: RESOLUCIÓN DE ENTIDADES (n={N} filas, {data['true_entity'].nunique()} entidades reales) ===")
    eval_cfg("Iter 0 (Baseline S7L/S7R + Greedy)", False, False, False, False)
    eval_cfg("Iter 1 (+Full Lev-1 7/9-dig DNI)", True, False, False, False)
    eval_cfg("Iter 2 (+Hungarian Bipartite Name Sim)", True, True, False, False)
    eval_cfg("Iter 3 (+Exact MILP Correlation Cluster)", True, True, True, False)
    eval_cfg("Iter 4 (+Phonetic/Bigram + Exact MILP)", True, True, True, True)

def run_benchmark_B1(df_w: pd.DataFrame, sim_fn) -> None:
    FUNC_WORDS = {"DE", "DEL", "LA", "LAS", "LOS", "Y", "E", "EN", "EL", "A", "AL", "POR", "PARA", "CON"}
    LEGAL_FORMS = {"ASOCIACION", "GREMIO", "SINDICATO", "COOPERATIVA", "FEDERACION", "COMITE", "CONSEJO"}
    TOPONYMS = {"MORRO", "SAMA", "TACNA", "MOQUEGUA", "AREQUIPA", "ISLAY", "MATARANI", "MOLLENDO", "QUILCA", "ATICO", "ILO", "PISCO", "SAN", "ANDRES", "ICA", "PUCUSANA", "LIMA", "CALLAO", "PARACHIQUE", "SECHURA", "PIURA", "ORGANOS", "NURO", "PAITA", "TORTUGA", "TALARA", "SALAVERRY", "CHIMBOTE", "CHANCAY", "LAMBAYEQUE", "JOSE", "ROSA", "MARCONA", "PARACAS", "CHINCHA", "HUACHO", "SUPE", "ANCON", "VENTANILLA", "TUMBES", "ZORRITOS", "MANCORA", "CABO", "BLANCO", "COCACHACRA", "CAMANA", "CHALA", "LOMAS", "PERU", "SUR", "NORTE", "CENTRO"}
    BOILER = FUNC_WORDS | LEGAL_FORMS | {"PESCADORES", "PESCADOR", "ARTESANALES", "ARTESANAL", "ARMADORES", "PESCA", "PESQUERA", "CONSUMO", "HUMANO", "DIRECTO", "OSPA", "DPA", "PUERTO", "CALETA", "DISTRITO", "PROVINCIA", "REGION", "EMBARCACIONES", "PROPIETARIOS", "EXTRACTORAS", "EXTRACTORES", "RECURSOS", "HIDROBIOLOGICOS", "ANEXO", "MENOR", "FARO", "UNICO", "UNICA", "ORGANIZACION", "SOCIAL", "MARITIMA", "MARITIMOS", "PRODUCTORES", "MARICULTORES"}
    GENERIC_PREFIXES = ("ASPARM", "ASARM", "ASPA", "APES", "SPAE", "ASOC", "APAR", "APER", "SUPA", "SUTP")

    def expand(s: str, keep_cap: bool) -> str:
        s = norm_ascii(s)
        if not s:
            return ""
        if keep_cap:
            s = re.sub(r"\b10\s*[-./]\s*20\b", " CAP_10_20 ", s)
        s = re.sub(r'[.,;:"\'`()/\-]+', " ", s)
        s = re.sub(r"\s+", " ", s).strip()
        reps = [
            (r"\bASOC\b|\bASOCIAC\b|\bAS\b|\bASO\b", "ASOCIACION"),
            (r"\bPESC\b|\bPESCAD\b|\bPESCAORES\b|\bPESCODORES\b|\bPESCADOES\b", "PESCADORES"),
            (r"\bART\b|\bARTES\b|\bARTESANAL\b", "ARTESANALES"),
            (r"\bARM\b|\bARMAD\b|\bAMADORES\b|\bAQMADORES\b", "ARMADORES"),
            (r"\bGREM\b|\bGRAMIO\b|\bGRSMIO\b|\bEREMINO\b|\bPREMIO\b|\bGENIO\b|\bENEMIGO\b|\bG\s+REMIO\b", "GREMIO"),
            (r"\bSIND\b|\bSINDIC\b|\bSNRICATO\b", "SINDICATO"),
            (r"\bCOOP\b|\bCOOPERAT\b", "COOPERATIVA"),
            (r"\bPROD\b", "PRODUCTORES"), (r"\bPROP\b", "PROPIETARIOS"),
            (r"\bEMB\b", "EMBARCACIONES"), (r"\bNAC\b", "NACIONAL"),
            (r"\bEXTR\b", "EXTRACTORES"), (r"\bMARIS\b", "MARISCOS"),
            (r"\bCHD\b", "CONSUMO HUMANO DIRECTO"), (r"\bCH\b", "CONSUMO HUMANO"),
            (r"\bPTO\b", "PUERTO"), (r"\bCAL\b", "CALETA"), (r"\bDIST\b", "DISTRITO"),
            (r"\bPROV\b", "PROVINCIA"), (r"\bREG\b", "REGION"),
            (r"\bMACRO\s+SUR\b", "MACROSUR"), (r"\bEL\s+PURO\b|\bAL\s+NURO\b", "EL NURO"),
            (r"\bMORA\s+SARA\b", "MORRO SAMA"), (r"\bPANACHIQUE\b|\bRACACHIQUE\b|\bPANACQUILE\b", "PARACHIQUE"),
            (r"\bBOLICHO\b|\bBOLICHITO\b", "BOLICHITOS"),
        ]
        for pat, rep in reps:
            s = re.sub(pat, rep, s)
        return re.sub(r"\s+", " ", s).strip()

    all_exps = sorted(set(df_w["organizacion_ospa"].apply(lambda x: expand(x, True))) - {""})
    df_f = Counter(w for doc in all_exps for w in set(doc.split()))
    IDF = {w: float(np.log((len(all_exps) + 1.0) / (c + 1.0)) + 1.0) for w, c in df_f.items()}
    MAX_IDF = max(IDF.values())

    GEO_CAL = [
        (r"\bMORRO\s*SAMA\b", "220109", "220109"), (r"\bMATARANI\b|\bISLAY\b", "040504", "040504"),
        (r"\bMOLLENDO\b", "040501", "040501"), (r"\bQUILCA\b", "040207", "040207"),
        (r"\bILO\b", "170301", "170301"), (r"\bPUCUSANA\b", "140123", "140123"),
        (r"\bSAN\s*ANDRES\b", "100507", "100507"), (r"\bPISCO\b", "100501", "100501"),
        (r"\bPARACHIQUE\b|\bSECHURA\b", "190801", "190801"),
        (r"\bEL\s*NURO\b|\bNURO\b", "190705", "190705_NURO"),
        (r"\bLOS\s*ORGANOS\b|\bORGANOS\b", "190705", "190705_ORG"),
        (r"\bPAITA\b|\bTORTUGA\b", "190501", "190501"), (r"\bLAMBAYEQUE\b", "130000", "130000"),
        (r"\bTACNA\b", "220000", "220000"), (r"\bMOQUEGUA\b", "170000", "170000"),
        (r"\bAREQUIPA\b", "040000", "040000"), (r"\bPIURA\b", "190000", "190000"), (r"\bICA\b", "100000", "100000"),
    ]

    def get_geo(s: str) -> tuple[str, str]:
        for pat, u, c in GEO_CAL:
            if re.search(pat, s):
                return u, c
        return "", ""

    def detect_acros(e: str) -> list[str]:
        toks = [t for t in e.split() if not t.startswith("CAP_")]
        out = []
        for t in toks:
            if 4 <= len(t) <= 14 and t not in BOILER and t not in TOPONYMS:
                vr = sum(c in "AEIOU" for c in t) / len(t)
                hd = any(c.isdigit() for c in t) and any(c.isalpha() for c in t)
                if hd or len(toks) <= 2 or vr < 0.36 or re.match(r"^(AA|AS|AP|SP|SU|GR|FI|CO|FE|AB|AE)[A-Z]{2,12}$", t):
                    if not re.search(r"(EROS|ITOS|ONES|ORES|ALES|ADOS|IDOS|TURA|MERO|ISTA|ARIO)$", t):
                        out.append(t)
        return out

    def acro_ent_sim(a: str, b: str) -> float:
        if a == b:
            return 1.0
        ac = re.sub(r"[^A-Z]", "", a.translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"})))
        bc = re.sub(r"[^A-Z]", "", b.translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"})))
        if not ac or not bc:
            return 0.0
        if ac == bc:
            return 0.96
        for pfx in GENERIC_PREFIXES:
            if ac.startswith(pfx) and bc.startswith(pfx):
                sa, sb = ac[len(pfx) :], bc[len(pfx) :]
                if not sa and not sb:
                    return 0.95
                if not sa or not sb:
                    return 0.50 if abs(len(ac) - len(bc)) <= 1 else 0.25
                return float(0.15 + 0.85 * (sim_fn(sa, sb) ** 2))
        return sim_fn(ac, bc)

    def acro_dp(acro: str, full: str, finite_gap: bool, concat_ocr: bool) -> float:
        a = re.sub(r"[^A-Z]", "", acro.translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"})) if concat_ocr else acro)
        words = [w for w in full.split() if len(w) >= 2 and not w.startswith("CAP_")]
        if len(a) < 4 or len(a) > 14 or len(words) < 2:
            return 0.0
        if a in words:
            return 0.96
        if concat_ocr:
            joined = "".join(words).translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"}))
            if abs(len(a) - len(joined)) <= 4 and sim_fn(a, joined) >= 0.72:
                return sim_fn(a, joined)
        a_vars = [a] + ([a.replace("DE", "", 1)] if "DE" in a[2:-2] and "DE" not in words else [])
        best = 0.0
        for av in a_vars:
            L, W = len(av), len(words)
            INF = 1e9
            dp = np.full((W + 1, L + 1), INF)
            dp[0, 0] = 0.0
            for wi in range(1, W + 1):
                word = words[wi - 1]
                idf_w = IDF.get(word, MAX_IDF) / MAX_IDF
                skip_c = 0.05 if word in FUNC_WORDS else (0.25 if (finite_gap and word in BOILER) else (0.25 + 1.05 * idf_w))
                is_last = wi == W
                for pos in range(L + 1):
                    if dp[wi - 1, pos] >= INF:
                        continue
                    base = dp[wi - 1, pos]
                    if base + skip_c < dp[wi, pos]:
                        dp[wi, pos] = base + skip_c
                    for k in range(1, min(4, len(word), L - pos) + 1):
                        c = sum((2.0 if (is_last or idf_w > 0.72) else 1.0) for t in range(k) if av[pos + t] != word[t])
                        if av[pos] != word[0]:
                            c += 1.4
                        if base + c < dp[wi, pos + k]:
                            dp[wi, pos + k] = base + c
                if finite_gap:
                    for pos in range(L):
                        if dp[wi, pos] + 1.25 < dp[wi, pos + 1]:
                            dp[wi, pos + 1] = dp[wi, pos] + 1.25
            if dp[W, L] < INF / 2:
                denom = (0.88 if finite_gap else 0.80) * L
                best = max(best, max(0.0, 1.0 - dp[W, L] / denom))
        return float(best)

    def score_pair(raw1: str, raw2: str, ver: str) -> float:
        keep_cap = ver == "iter2b"
        e1, e2 = expand(raw1, keep_cap), expand(raw2, keep_cap)
        t1 = [w for w in e1.split() if w not in FUNC_WORDS and len(w) >= 2]
        t2 = [w for w in e2.split() if w not in FUNC_WORDS and len(w) >= 2]
        ac1, ac2 = set(detect_acros(e1)), set(detect_acros(e2))
        top1, top2 = {t for t in t1 if t in TOPONYMS}, {t for t in t2 if t in TOPONYMS}
        leg1, leg2 = {t for t in t1 if t in LEGAL_FORMS}, {t for t in t2 if t in LEGAL_FORMS}
        cor1 = {t for t in t1 if t not in BOILER and t not in TOPONYMS and t not in ac1}
        cor2 = {t for t in t2 if t not in BOILER and t not in TOPONYMS and t not in ac2}
        a_sim = acro_ent_sim if ver == "iter2b" else sim_fn

        if ver == "iter0":
            def stf(x, y):
                wx = np.array([IDF.get(w, MAX_IDF) for w in x]); wx /= np.linalg.norm(wx)
                wy = np.array([IDF.get(w, MAX_IDF) for w in y]); wy /= np.linalg.norm(wy)
                sc = 0.0
                for i, a in enumerate(x):
                    bs, bj = max(((sim_fn(a, b), j) for j, b in enumerate(y)), key=lambda z: z[0])
                    if bs >= 0.72:
                        sc += wx[i] * wy[bj] * bs
                return float(min(1.0, sc))
            s_lex = 0.5 * (stf(t1, t2) + stf(t2, t1))
        else:
            def tic(w):
                bw = IDF.get(w, MAX_IDF)
                if w.startswith("CAP_"):
                    return 1.8 * MAX_IDF
                return 0.35 * bw if w in BOILER else 1.35 * bw
            w1, w2 = np.array([tic(w) for w in t1]), np.array([tic(w) for w in t2])
            S = np.array([[a_sim(a, b) if (a in ac1 and b in ac2) else sim_fn(a, b) for b in t2] for a in t1])
            St = np.where(S >= 0.70, S, 0.0)
            ri, ci = linear_sum_assignment(-(St * np.minimum(w1[:, None], w2[None, :])))
            mw, ms = np.minimum(w1[ri], w2[ci]), St[ri, ci]
            ss = float(np.sum(mw * ms) / (0.5 * (w1.sum() + w2.sum())))
            sc = float(np.sum(mw * ms) / min(w1.sum(), w2.sum())) if min(len(t1), len(t2)) >= 2 else ss
            s_lex = 0.55 * ss + 0.45 * sc

        s_acr = 0.0
        for x in ac1:
            for y in ac2:
                s = a_sim(x, y)
                if s >= 0.72:
                    s_acr = max(s_acr, s)
        fg, co = (ver == "iter2b"), (ver != "iter0")
        for x in ac1:
            s_acr = max(s_acr, acro_dp(x, e2, fg, co))
        for y in ac2:
            s_acr = max(s_acr, acro_dp(y, e1, fg, co))
        if ver != "iter0":
            j1 = "".join(w for w in t1 if w not in TOPONYMS and not w.startswith("CAP_")).translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"}))
            j2 = "".join(w for w in t2 if w not in TOPONYMS and not w.startswith("CAP_")).translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"}))
            if 5 <= len(j1) <= 15:
                for y in ac2:
                    s_acr = max(s_acr, a_sim(j1, y))
                s_acr = max(s_acr, acro_dp(j1, e2, fg, co))
            if 5 <= len(j2) <= 15:
                for x in ac1:
                    s_acr = max(s_acr, a_sim(j2, x))
                s_acr = max(s_acr, acro_dp(j2, e1, fg, co))

        pen = 0.0
        u1, c1 = get_geo(e1)
        u2, c2 = get_geo(e2)
        if ver == "iter0":
            if u1 and u2 and u1 != u2 and (u1[:2] != u2[:2] or (not u1.endswith("00") and not u2.endswith("00"))):
                pen += 6.0
        else:
            if c1 and c2 and c1 != c2 and (u1[:2] != u2[:2] or (not u1.endswith("00") and not u2.endswith("00"))):
                pen += 6.0
        if top1 and top2 and not (top1 & top2) and max(sim_fn(x, y) for x in top1 for y in top2) < 0.78:
            pen += 4.5
        if ac1 and ac2 and max(a_sim(x, y) for x in ac1 for y in ac2) < 0.72 and s_acr < 0.75:
            pen += 5.5
        if cor1 and cor2 and max(sim_fn(x, y) for x in cor1 for y in cor2) < 0.68:
            pen += 4.5
        if ver != "iter0" and (top1 & top2) and cor1 and cor2:
            um1 = [x for x in cor1 if max(sim_fn(x, y) for y in cor2) < 0.72]
            um2 = [y for y in cor2 if max(sim_fn(y, x) for x in cor1) < 0.72]
            if um1 and um2 and s_acr < 0.80:
                pen += 3.5
        if leg1 and leg2 and not (leg1 & leg2) and s_acr < 0.80 and ("COOPERATIVA" in (leg1 | leg2) or not (cor1 & cor2)):
            pen += 2.2
        return 8.0 * (max(s_lex, 0.95 * s_acr) - 0.57) - pen

    print(f"\n=== 3. BENCHMARK B1: OSPAs REALES ({len(B1_POS_PAIRS)} POS + {len(B1_HARD_NEG_PAIRS)} HARD NEG) ===")
    for ver, lbl in [
        ("iter0", "Iter 0 (Baseline SoftTFIDF + UBIGEO distrital)"),
        ("iter1", "Iter 1 (+Húngaro IC + Caleta-Geo + OCR-Concat)"),
        ("iter2b", "Iter 2b Campeón (+Entropía Prefijo + Gap DP + CAP)"),
    ]:
        yt, ys = [], []
        for a, b in B1_POS_PAIRS:
            yt.append(1)
            ys.append(score_pair(a, b, ver))
        for a, b in B1_HARD_NEG_PAIRS:
            yt.append(0)
            ys.append(score_pair(a, b, ver))
        tp = sum(1 for a, b in zip(yt, ys) if a == 1 and b > 0)
        fp = sum(1 for a, b in zip(yt, ys) if a == 0 and b > 0)
        fn = sum(1 for a, b in zip(yt, ys) if a == 1 and b <= 0)
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn)
        f1 = 2 * prec * rec / (prec + rec)
        print(
            f"  {lbl:52s} | P={prec*100:6.2f}% R={rec*100:5.2f}% F1={f1*100:5.2f}% "
            f"| AUC={roc_auc_score(yt, ys):.4f} | FP={fp:2d}/25 | FN={fn:2d}/30"
        )

def fmt_ep(pairs: list[tuple[int, int]]) -> str:
    ordered = sorted(set(pairs), key=lambda x: (x[1], x[0]))
    return " | ".join(f"ev{eid:03d}_p{pg:03d}" for eid, pg in ordered)

def pava_inc(vals: list[float]) -> list[float]:
    blocks = [[v, 1] for v in vals]
    i = 0
    while i < len(blocks) - 1:
        if blocks[i][0] > blocks[i + 1][0]:
            tw = blocks[i][1] + blocks[i + 1][1]
            blocks[i] = [(blocks[i][0] * blocks[i][1] + blocks[i + 1][0] * blocks[i + 1][1]) / tw, tw]
            blocks.pop(i + 1)
            if i > 0:
                i -= 1
        else:
            i += 1
    out: list[float] = []
    for v, w in blocks:
        out.extend([v] * w)
    return out

def get_geo_pair(s: str) -> tuple[str, str]:
    t = norm_ascii(s)
    if not t:
        return "", ""
    for pat, ub, cal in RENIEC_GEO_CALETA:
        if re.search(pat, t):
            return ub, cal
    return "", ""

def ub_spec(c: str) -> int:
    if not c or c == "NA":
        return 0
    if not c.endswith("00"):
        return 3
    if not c.endswith("0000"):
        return 2
    return 1

def expand_ospa(s: str) -> str:
    s = norm_ascii(s)
    if not s:
        return ""
    s = re.sub(r"\b10\s*[-./]\s*20\b", " CAP_10_20 ", s)
    s = re.sub(r'[.,;:"\'`()/\-]+', " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    reps = [
        (r"\bASOC\b|\bASOCIAC\b|\bAS\b|\bASO\b", "ASOCIACION"),
        (r"\bPESC\b|\bPESCAD\b|\bPESCAORES\b|\bPESCODORES\b|\bPESCADOES\b|\bPESCADO\b", "PESCADORES"),
        (r"\bART\b|\bARTES\b|\bARTESANAL\b", "ARTESANALES"),
        (r"\bARM\b|\bARMAD\b|\bAMADORES\b|\bAQMADORES\b", "ARMADORES"),
        (r"\bGREM\b|\bGRAMIO\b|\bGRSMIO\b|\bEREMINO\b|\bPREMIO\b|\bGENIO\b|\bENEMIGO\b|\bG\s+REMIO\b", "GREMIO"),
        (r"\bSIND\b|\bSINDIC\b|\bSNRICATO\b", "SINDICATO"),
        (r"\bCOOP\b|\bCOOPERAT\b", "COOPERATIVA"),
        (r"\bPROD\b", "PRODUCTORES"), (r"\bPROP\b", "PROPIETARIOS"),
        (r"\bEMB\b", "EMBARCACIONES"), (r"\bNAC\b", "NACIONAL"),
        (r"\bEXTR\b", "EXTRACTORES"), (r"\bMARIS\b", "MARISCOS"),
        (r"\bCHD\b", "CONSUMO HUMANO DIRECTO"), (r"\bCH\b", "CONSUMO HUMANO"),
        (r"\bPTO\b", "PUERTO"), (r"\bCAL\b", "CALETA"), (r"\bDIST\b", "DISTRITO"),
        (r"\bPROV\b", "PROVINCIA"), (r"\bREG\b", "REGION"),
        (r"\bMACRO\s+SUR\b", "MACROSUR"), (r"\bEL\s+PURO\b|\bAL\s+NURO\b", "EL NURO"),
        (r"\bMORA\s+SARA\b", "MORRO SAMA"), (r"\bPANACHIQUE\b|\bRACACHIQUE\b|\bPANACQUILE\b", "PARACHIQUE"),
        (r"\bBOLICHO\b|\bBOLICHITO\b", "BOLICHITOS"),
    ]
    for pat, rep in reps:
        s = re.sub(pat, rep, s)
    return re.sub(r"\s+", " ", s).strip()

def learn_ocr_costs(df_w: pd.DataFrame) -> dict[tuple[str, str], float]:
    def align_subs(a: str, b: str) -> list[tuple[str, str]]:
        m, n = len(a), len(b)
        dp = np.zeros((m + 1, n + 1), dtype=int)
        for i in range(m + 1):
            dp[i, 0] = i
        for j in range(n + 1):
            dp[0, j] = j
        for i in range(1, m + 1):
            for j in range(1, n + 1):
                c = 0 if a[i - 1] == b[j - 1] else 1
                dp[i, j] = min(dp[i - 1, j] + 1, dp[i, j - 1] + 1, dp[i - 1, j - 1] + c)
        if dp[m, n] == 0 or dp[m, n] / max(m, n) > 0.35:
            return []
        subs, i, j = [], m, n
        while i > 0 and j > 0:
            c = 0 if a[i - 1] == b[j - 1] else 1
            if dp[i, j] == dp[i - 1, j - 1] + c:
                if c == 1:
                    subs.append((a[i - 1], b[j - 1]) if a[i - 1] < b[j - 1] else (b[j - 1], a[i - 1]))
                i -= 1
                j -= 1
            elif dp[i, j] == dp[i - 1, j] + 1:
                i -= 1
            else:
                j -= 1
        return subs

    emp_cnt: Counter[tuple[str, str]] = Counter()
    for _, grp in df_w[df_w["dni_status"] == "OK_8_DIGITS"].groupby("dni_final"):
        if len(grp) < 2:
            continue
        for col in ("apellido_paterno", "apellido_materno", "nombres"):
            toks = sorted(set(t for s in grp[col] for t in tokenize_name(s) if len(t) >= 4 and t.isalpha()))
            for i in range(len(toks)):
                for j in range(i + 1, len(toks)):
                    for pr in align_subs(toks[i], toks[j]):
                        emp_cnt[pr] += 1

    costs = dict(BASE_OCR_COST)
    for pair, cnt in emp_cnt.items():
        if cnt >= 2:
            prior = BASE_OCR_COST.get(pair, 1.0)
            emp_c = max(0.22, 0.72 - 0.14 * np.log1p(cnt))
            w_emp = cnt / (cnt + 3.0)
            costs[pair] = round((1.0 - w_emp) * prior + w_emp * emp_c, 3)
    return costs

def make_ocr_lev(cost_dict: dict[tuple[str, str], float]):
    cache: dict[tuple[str, str], float] = {}

    def _sim(a: str, b: str) -> float:
        if a == b:
            return 1.0
        if not a or not b:
            return 0.0
        key = (a, b) if a < b else (b, a)
        if key in cache:
            return cache[key]
        m, n = len(a), len(b)
        if abs(m - n) / max(m, n) > 0.65:
            cache[key] = 0.0
            return 0.0
        prev = np.arange(n + 1, dtype=float)
        for i in range(1, m + 1):
            curr = np.empty(n + 1, dtype=float)
            curr[0] = i
            ca = a[i - 1]
            for j in range(1, n + 1):
                cb = b[j - 1]
                sc = 0.0 if ca == cb else cost_dict.get((ca, cb) if ca < cb else (cb, ca), 1.0)
                curr[j] = min(prev[j] + 1.0, curr[j - 1] + 1.0, prev[j - 1] + sc)
            prev = curr
        res = max(0.0, 1.0 - prev[n] / max(m, n))
        cache[key] = res
        return res

    return _sim

def solve_milp_component(comp_nodes: list[int], adj: dict[int, dict[int, float]]) -> list[list[int]] | None:
    k = len(comp_nodes)
    if k <= 1:
        return [comp_nodes]
    if k == 2:
        u, v = comp_nodes
        return [[u, v]] if adj[u].get(v, 0.0) > 0 else [[u], [v]]
    pair_idx, c_obj, idx = {}, [], 0
    for a in range(k):
        for b in range(a + 1, k):
            pair_idx[(a, b)] = idx
            c_obj.append(adj[comp_nodes[a]].get(comp_nodes[b], 0.0))
            idx += 1
    rA, cA, vA, nc = [], [], [], 0
    for a in range(k):
        for b in range(a + 1, k):
            for c in range(b + 1, k):
                eab, eac, ebc = pair_idx[(a, b)], pair_idx[(a, c)], pair_idx[(b, c)]
                for p1, p2, p3 in [(eab, eac, ebc), (eac, eab, ebc), (ebc, eab, eac)]:
                    rA.extend([nc, nc, nc])
                    cA.extend([p1, p2, p3])
                    vA.extend([1.0, -1.0, -1.0])
                    nc += 1
    res = milp(
        c=np.array(c_obj),
        integrality=np.ones(idx),
        bounds=Bounds(0, 1),
        constraints=LinearConstraint(csc_matrix((vA, (rA, cA)), shape=(nc, idx)), -np.inf, 0.0),
    )
    if not res.success:
        return None
    xs = np.round(res.x).astype(int)
    par = list(range(k))

    def fnd(z: int) -> int:
        while par[z] != z:
            par[z] = par[par[z]]
            z = par[z]
        return z

    for (a, b), vi in pair_idx.items():
        if xs[vi] == 0:
            ra, rb = fnd(a), fnd(b)
            if ra != rb:
                par[rb] = ra
    grps = defaultdict(list)
    for a in range(k):
        grps[fnd(a)].append(comp_nodes[a])
    return list(grps.values())

def exact_milp_cc(n_nodes: int, adj: dict[int, dict[int, float]], milp_limit: int = 24) -> tuple[list[int], int, int]:
    vis = [False] * n_nodes
    cl = [-1] * n_nodes
    cid = 0
    milp_cnt = greedy_cnt = 0
    for i in range(n_nodes):
        if vis[i]:
            continue
        comp, q = [], [i]
        vis[i] = True
        while q:
            u = q.pop()
            comp.append(u)
            for v, w in adj[u].items():
                if w > 0 and not vis[v]:
                    vis[v] = True
                    q.append(v)
        if len(comp) == 1:
            cl[comp[0]] = cid
            cid += 1
            continue
        if len(comp) <= milp_limit:
            parts = solve_milp_component(comp, adj)
            if parts is not None:
                milp_cnt += 1
                for pt in parts:
                    for u in pt:
                        cl[u] = cid
                    cid += 1
                continue
        greedy_cnt += 1
        sidx = {u: k for k, u in enumerate(comp)}
        sadj: dict[int, dict[int, float]] = defaultdict(dict)
        for u in comp:
            for v, w in adj[u].items():
                if v in sidx:
                    sadj[sidx[u]][sidx[v]] = w
        scl = greedy_cc(len(comp), sadj)
        mp: dict[int, int] = {}
        for k, u in enumerate(comp):
            if scl[k] not in mp:
                mp[scl[k]] = cid
                cid += 1
            cl[u] = mp[scl[k]]
    return cl, milp_cnt, greedy_cnt

class DiscriminativeSemiMarkovParserCampeon:
    def __init__(self, C: float = 2.5):
        self.sur_cnt: Counter[str] = Counter()
        self.nom_cnt: Counter[str] = Counter()
        self.char_bg: Counter[str] = Counter()
        self.vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True, min_df=1)
        self.clf = LogisticRegression(C=C, max_iter=500, class_weight="balanced")
        self.pcache: dict[str, float] = {}

    def fit(self, df_ref: pd.DataFrame) -> None:
        X_t, y = [], []
        for _, r in df_ref.iterrows():
            for t in tokenize_name(r["apellido_paterno"]) + tokenize_name(r["apellido_materno"]):
                if t not in PARTICLES and len(t) >= 2 and t.isalpha():
                    self.sur_cnt[t] += 1
                    X_t.append(t)
                    y.append(1)
                    for k in range(len(t) - 1):
                        self.char_bg[t[k:k + 2]] += 1
            for t in tokenize_name(r["nombres"]):
                if t not in PARTICLES and len(t) >= 2 and t.isalpha():
                    self.nom_cnt[t] += 1
                    X_t.append(t)
                    y.append(0)
                    for k in range(len(t) - 1):
                        self.char_bg[t[k:k + 2]] += 1
        self.clf.fit(self.vec.fit_transform(X_t), y)
        self.pcache = {}

    def _is_noise(self, tok: str) -> bool:
        return tok.isdigit() or (tok in NOISE_LEX) or (len(tok) >= 6 and sum(c.isdigit() for c in tok) >= 3)

    def _smart_repair(self, tok: str) -> str:
        if tok.isdigit() or tok.isalpha():
            return tok
        if not (sum(c.isdigit() for c in tok) in (1, 2) and sum(c.isalpha() for c in tok) >= 2):
            return tok
        om = {"0": ["O"], "1": ["I", "L"], "3": ["E"], "4": ["A"], "5": ["S"], "6": ["E", "G"], "7": ["T"], "8": ["B"], "9": ["G"]}
        cands = [""]
        for ch in tok:
            cands = [p + r for p in cands for r in om[ch]] if ch in om else [p + ch for p in cands]
        return max(
            cands,
            key=lambda w: (1000 + self.sur_cnt[w] + self.nom_cnt[w])
            if (self.sur_cnt[w] + self.nom_cnt[w]) > 0
            else sum(np.log1p(self.char_bg[w[k:k + 2]]) for k in range(len(w) - 1)),
        )

    def _clean_seq(self, toks: list[str]) -> list[str]:
        d: list[str] = []
        for t in toks:
            if not d or d[-1] != t:
                d.append(t)
        s, e = 0, len(d)
        while s < e and self._is_noise(d[s]):
            s += 1
        while e > s and self._is_noise(d[e - 1]):
            e -= 1
        return [self._smart_repair(t) for t in d[s:e]]

    def _p_sur(self, t: str) -> float:
        if t not in self.pcache:
            p_c = float(self.clf.predict_proba(self.vec.transform([t]))[0, 1])
            cs, cn = self.sur_cnt[t], self.nom_cnt[t]
            ct = cs + cn
            wl = ct / (ct + 2.5)
            pl = (cs + 0.5) / (ct + 1.0) if ct > 0 else 0.5
            self.pcache[t] = float(np.clip(wl * pl + (1.0 - wl) * p_c, 0.01, 0.99))
        return self.pcache[t]

    def emit_score(self, tok: str, role: str) -> float:
        t = self._smart_repair(tok)
        if self._is_noise(tok):
            return -6.0
        if t in PARTICLES:
            return -0.15 if role in ("AP", "AM") else -2.2
        ps = self._p_sur(t)
        return float(np.log(ps)) if role in ("AP", "AM") else float(np.log(1.0 - ps))

    def seg_score(self, seg: list[str], role: str) -> float:
        if not seg:
            return -10.0
        sc = sum(self.emit_score(t, role) for t in seg)
        if role in ("AP", "AM"):
            if len(seg) == 1 and seg[0] in PARTICLES:
                sc -= 5.0
            elif len(seg) == 2:
                sc += 2.6 if (seg[0] in {"DE", "DEL", "LA", "LOS", "LAS", "SAN", "SANTA", "DA", "DO"} and seg[1] not in PARTICLES) else -3.8
            elif len(seg) == 3:
                sc += 3.5 if (seg[0] == "DE" and seg[1] in {"LA", "LOS", "LAS"} and seg[2] not in PARTICLES) else (2.8 if seg[:2] == ["VDA", "DE"] else -7.0)
            elif len(seg) > 3:
                sc -= 12.0
        else:
            sc += 0.25 if len(seg) == 1 else (0.35 if len(seg) == 2 else (-1.2 if len(seg) == 3 else -5.0))
            if seg[-1] in {"DE", "DEL", "LA", "LOS", "LAS", "Y"}:
                sc -= 4.5
        return sc

    def parse_raw(self, raw_str: str, page_lp: dict[str, float] | None = None):
        if page_lp is None:
            page_lp = {"AP_AM_NOM": 0.0, "NOM_AP_AM": 0.0}
        raw_n = norm_ascii(raw_str)
        if "," in raw_n:
            l_s, r_s = raw_n.split(",", 1)
            left = self._clean_seq(re.findall(r"[A-Z0-9]+", l_s))
            right = self._clean_seq(re.findall(r"[A-Z0-9]+", r_s))
            if left and right and len(left) <= 5 and len(right) <= 4:
                if len(left) == 1:
                    return left[0], "", " ".join(right), 0.96, "AP_AM_NOM"
                cands = [
                    (self.seg_score(left[:i], "AP") + self.seg_score(left[i:], "AM"), " ".join(left[:i]), " ".join(left[i:]))
                    for i in range(1, len(left))
                ]
                if len(left) <= 3 and left[0] in {"DE", "DEL", "LA", "SAN", "SANTA"}:
                    cands.append((self.seg_score(left, "AP") - 0.5, " ".join(left), ""))
                cands.sort(key=lambda x: -x[0])
                scs = np.array([c[0] for c in cands])
                probs = np.exp(scs - scs.max())
                probs /= probs.sum()
                return cands[0][1], cands[0][2], " ".join(right), float(max(0.88, probs[0])), "AP_AM_NOM"
        seq = self._clean_seq(re.findall(r"[A-Z0-9]+", raw_n))
        non_p = [t for t in seq if t not in PARTICLES]
        m = len(seq)
        if m == 0 or len(non_p) == 0:
            return "", "", "", 0.0, "NONE"
        if m > 7:
            return "", "", "", 0.0, "OVERFLOW"
        if m == 1:
            return (seq[0], "", "", 0.5, "SINGLE") if self.emit_score(seq[0], "AP") >= self.emit_score(seq[0], "NOM") else ("", "", seq[0], 0.5, "SINGLE")
        if m == 2:
            sc1 = self.seg_score([seq[0]], "AP") + self.seg_score([seq[1]], "NOM") + page_lp["AP_AM_NOM"]
            sc2 = self.seg_score([seq[0]], "NOM") + self.seg_score([seq[1]], "AP") + page_lp["NOM_AP_AM"]
            p = float(1.0 / (1.0 + np.exp(-abs(sc1 - sc2))))
            return (seq[0], "", seq[1], p, "AP_AM_NOM") if sc1 >= sc2 else (seq[1], "", seq[0], p, "NOM_AP_AM")
        cands = []
        for i in range(1, min(4, m - 1)):
            for j in range(i + 1, min(i + 4, m)):
                cands.append((
                    self.seg_score(seq[:i], "AP") + self.seg_score(seq[i:j], "AM") + self.seg_score(seq[j:], "NOM") + page_lp["AP_AM_NOM"],
                    " ".join(seq[:i]), " ".join(seq[i:j]), " ".join(seq[j:]), "AP_AM_NOM",
                ))
        for i in range(1, m - 1):
            for j in range(i + 1, min(i + 4, m)):
                if m - j > 3:
                    continue
                cands.append((
                    self.seg_score(seq[:i], "NOM") + self.seg_score(seq[i:j], "AP") + self.seg_score(seq[j:], "AM") + page_lp["NOM_AP_AM"],
                    " ".join(seq[i:j]), " ".join(seq[j:]), " ".join(seq[:i]), "NOM_AP_AM",
                ))
        cands.sort(key=lambda x: -x[0])
        scs = np.array([c[0] for c in cands])
        probs = np.exp(scs - scs.max())
        probs /= probs.sum()
        return cands[0][1], cands[0][2], cands[0][3], float(probs[0]), cands[0][4]

def run_champion_pipeline(
    input_csv: str,
    eventos_csv: str | None,
    actores_v2_csv: str | None,
    out_actores: str,
    out_ospas: str,
) -> None:
    t0 = time.time()
    df_raw = pd.read_csv(input_csv, dtype=str, keep_default_na=False)

    # Mapa opcional de eventos canónicos (si existe validacion_eventos_v2.csv)
    raw_to_canon_ev: dict[str, str] = {}
    if eventos_csv and os.path.exists(eventos_csv):
        df_ev = pd.read_csv(eventos_csv, dtype=str, keep_default_na=False)
        for _, r in df_ev.iterrows():
            for eid in r["event_ids_origen"].split("|"):
                if eid.strip():
                    raw_to_canon_ev[eid.strip()] = r["evento_canonico_propuesto"]

    # Mapa opcional de etiquetas de anomalías heredadas de v2
    row_v2_anoms: dict[str, str] = {}
    if actores_v2_csv and os.path.exists(actores_v2_csv):
        df_act_v2 = pd.read_csv(actores_v2_csv, dtype=str, keep_default_na=False)
        for _, r in df_act_v2.iterrows():
            an = r["tipo_anomalia"]
            for rid in r["row_ids"].split("|"):
                if rid.strip():
                    row_v2_anoms[rid.strip()] = an

    quarantine_mask = df_raw["observacion_visual"].isin(["FILA_VACIA", "ILEGIBLE"])
    df_w = df_raw[~quarantine_mask].copy().reset_index(drop=True)
    df_w["ev_canon"] = df_w["event_id"].map(raw_to_canon_ev).fillna(df_w["event_id"])
    N = len(df_w)
    print(f"[1/6] Cargadas {N} filas útiles ({quarantine_mask.sum()} filas FILA_VACIA/ILEGIBLE excluidas a cuarentena).")

    # Pre-paso estructural de DNI (SUNAT Mod-11 RUC-10/20 + concatenación DNI/Celular)
    dni_vals, dni_notes, cel_vals = [], [], []
    for _, r in df_w.iterrows():
        d, c, note = r["dni_final"].strip(), r["celular_final"].strip(), ""
        if len(d) == 11 and d.startswith("10") and sunat_ruc_valid(d):
            d, note = d[2:10], "DNI_EXTRAIDO_DE_RUC10_SUNAT"
        elif len(d) == 11 and d.startswith("20") and sunat_ruc_valid(d):
            d, note = "", "RUC20_JURIDICA_NO_ES_DNI"
        elif len(d) == 17 and d[8] == "9":
            if not c or c in DUMMY_CELS:
                c = d[8:]
            d, note = d[:8], "DNI_SEPARADO_DE_CONCAT17_CON_CEL"
        elif len(d) == 16 and d[8] == "9":
            d, note = d[:8], "DNI_SEPARADO_DE_CONCAT16_CON_CEL8"
        dni_vals.append(d)
        dni_notes.append(note)
        cel_vals.append(c)

    df_w["dni_c"] = dni_vals
    df_w["dni_struct_note"] = dni_notes
    df_w["cel_c"] = cel_vals
    df_w["mail_c"] = df_w["correo"].str.strip().str.lower()
    df_w["ap_c"] = df_w["apellido_paterno"].apply(clean_ws)
    df_w["am_c"] = df_w["apellido_materno"].apply(clean_ws)
    df_w["nom_c"] = df_w["nombres"].apply(clean_ws)

    # Aprendizaje empírico de costos OCR
    emp_ocr = learn_ocr_costs(df_w)
    ocr_lev_sim = make_ocr_lev(emp_ocr)

    # Parseo Onomástico Discriminativo (2 pasadas con prior de página)
    clean_ref = df_w[
        (df_w["estado_confianza"] == "VERIFICADO")
        & (df_w["observacion_visual"] == "OK")
        & (df_w["dni_status"] == "OK_8_DIGITS")
        & (df_w["ap_c"] != "")
        & (df_w["am_c"] != "")
        & (df_w["nom_c"] != "")
        & (~df_w["ap_c"].str.contains(r"\d|@|,", regex=True))
        & (~df_w["am_c"].str.contains(r"\d|@|,", regex=True))
        & (~df_w["nom_c"].str.contains(r"\d|@|,", regex=True))
    ]
    parser = DiscriminativeSemiMarkovParserCampeon(C=2.5)
    parser.fit(clean_ref)

    def extract_name_input(r: pd.Series) -> str:
        ap, am, nom = r["ap_c"], r["am_c"], r["nom_c"]
        joined_n = norm_ascii(f"{ap} {am} {nom}")
        if re.search(r"\b(MORRO\s*SAMA|GREMIO\s+DE\s+PESCADOR|ASOCIACION\s+DE)\b", joined_n):
            return ""
        if len(nom) > 35 or len(ap) > 25:
            return norm_ascii(f"{ap} {am} {nom}")
        crudo = norm_ascii(r["texto_crudo"])
        m_num = re.search(r"\b\d{6,}\b", crudo)
        prefix = crudo[: m_num.start()].strip() if m_num else crudo
        prefix = re.sub(r"^\d{1,3}[\s.)\-]+", "", prefix)
        toks_pref = re.findall(r"[A-Z0-9]+", prefix)
        toks_fields = tokenize_name(ap) + tokenize_name(am) + tokenize_name(nom)
        if 2 <= len(toks_pref) <= 6 and toks_fields:
            if len(set(toks_pref) & set(toks_fields)) / max(1, min(len(toks_pref), len(toks_fields))) >= 0.50:
                return prefix
        return norm_ascii(f"{ap} {am} {nom}")

    row_inputs = [extract_name_input(r) for _, r in df_w.iterrows()]
    page_votes = defaultdict(lambda: {"AP_AM_NOM": 1.0, "NOM_AP_AM": 1.0})
    for idx, inp in enumerate(row_inputs):
        _, _, _, c, tmpl = parser.parse_raw(inp)
        if tmpl in ("AP_AM_NOM", "NOM_AP_AM") and c >= 0.65:
            page_votes[df_w.iloc[idx]["page"]][tmpl] += c

    p_ap, p_am, p_nom, p_conf, p_tmpl = [], [], [], [], []
    for idx, inp in enumerate(row_inputs):
        pv = page_votes[df_w.iloc[idx]["page"]]
        tot_v = pv["AP_AM_NOM"] + pv["NOM_AP_AM"]
        lp = {"AP_AM_NOM": 1.5 * np.log(pv["AP_AM_NOM"] / tot_v), "NOM_AP_AM": 1.5 * np.log(pv["NOM_AP_AM"] / tot_v)}
        ap, am, nom, c, tmpl = parser.parse_raw(inp, lp)
        p_ap.append(ap)
        p_am.append(am)
        p_nom.append(nom)
        p_conf.append(c)
        p_tmpl.append(tmpl)

    df_w["m_ap"], df_w["m_am"], df_w["m_nom"] = p_ap, p_am, p_nom
    df_w["m_parse_conf"], df_w["m_tmpl"] = p_conf, p_tmpl
    df_w["m_full"] = (df_w["m_ap"] + " " + df_w["m_am"] + " " + df_w["m_nom"]).str.strip().str.replace(r"\s+", " ", regex=True)
    print(f"[2/6] Parseo Semi-Markov Discriminativo completado ({time.time() - t0:.1f}s).")

    # --- Preparación Track A ---
    name_tok_df = Counter(t for fn in df_w["m_full"] for t in set(fn.split()) if len(t) >= 2)
    NAME_IDF = {t: float(np.log((N + 1.0) / (c + 1.0)) + 1.0) for t, c in name_tok_df.items()}
    MAX_NIDF = max(NAME_IDF.values())

    def hungarian_name_sim(s1: str, s2: str) -> float:
        t1 = [w for w in s1.split() if len(w) >= 2 and w not in PARTICLES]
        t2 = [w for w in s2.split() if len(w) >= 2 and w not in PARTICLES]
        if not t1 or not t2:
            return 0.0
        w1 = np.array([NAME_IDF.get(w, MAX_NIDF) for w in t1])
        w2 = np.array([NAME_IDF.get(w, MAX_NIDF) for w in t2])
        S = np.array([[ocr_lev_sim(a, b) for b in t2] for a in t1])
        ri, ci = linear_sum_assignment(-(S * np.minimum(w1[:, None], w2[None, :])))
        ms, mw = S[ri, ci], np.minimum(w1[ri], w2[ci])
        score = float(np.sum(mw * ms) / (0.5 * (w1.sum() + w2.sum())))
        r_min = float(np.sum(mw * ms) / min(w1.sum(), w2.sum()))
        if min(len(t1), len(t2)) >= 2 and int((ms >= 0.72).sum()) < 2:
            return 0.50 * score
        return 0.55 * score + 0.45 * r_min

    cand_A: set[tuple[int, int]] = set()
    dni_8_set = {x for x in df_w["dni_c"] if len(x) == 8 and x not in DUMMY_DNIS}
    dni_blk = defaultdict(list)
    for i, r in df_w.iterrows():
        d, st = r["dni_c"], r["dni_status"]
        if not d or d in DUMMY_DNIS:
            continue
        if len(d) == 8:
            dni_blk[("EX", d)].append(i)
            for pos in range(8):
                dni_blk[("H1", pos, d[:pos] + "*" + d[pos + 1 :])].append(i)
                dni_blk[("DEL7", d[:pos] + d[pos + 1 :])].append(i)
            if st == "NEEDS_REVIEW_7_DIGITS" and d.startswith("0"):
                dni_blk[("DEL7", d[1:])].append(i)
            if st == "NEEDS_REVIEW_9_DIGITS":
                for pos in range(8):
                    dni_blk[("PFX7", d[:pos] + d[pos + 1 :])].append(i)
            dni_blk[("PFX7", d[:7])].append(i)
        elif len(d) >= 12:
            for pos in range(len(d) - 7):
                w8 = d[pos : pos + 8]
                if w8 in dni_8_set:
                    dni_blk[("EX", w8)].append(i)
    for idxs in dni_blk.values():
        if 1 < len(idxs) <= 50:
            for a in range(len(idxs)):
                for b in range(a + 1, len(idxs)):
                    cand_A.add((min(idxs[a], idxs[b]), max(idxs[a], idxs[b])))

    cel_blk = defaultdict(list)
    for i, c in enumerate(df_w["cel_c"]):
        if re.match(r"^9\d{8}$", c) and c not in DUMMY_CELS:
            cel_blk[c].append(i)
    for idxs in cel_blk.values():
        if 1 < len(idxs) <= 40:
            for a in range(len(idxs)):
                for b in range(a + 1, len(idxs)):
                    cand_A.add((min(idxs[a], idxs[b]), max(idxs[a], idxs[b])))

    tok_blk = defaultdict(list)
    for i, fn in enumerate(df_w["m_full"]):
        toks = sorted(set(t for t in fn.split() if len(t) >= 3 and t not in PARTICLES))
        for t in toks:
            if len(t) >= 4:
                tok_blk[("TOK", t)].append(i)
            ph = spanish_phonetic(t)
            if len(ph) >= 3:
                tok_blk[("PH", ph)].append(i)
        for a in range(len(toks)):
            for b in range(a + 1, len(toks)):
                p1, p2 = spanish_phonetic(toks[a]), spanish_phonetic(toks[b])
                if p1 and p2:
                    tok_blk[("BI", p1, p2)].append(i)
    for k, idxs in tok_blk.items():
        lim = 30 if k[0] in ("TOK", "PH") else 20
        if 1 < len(idxs) <= lim:
            for a in range(len(idxs)):
                for b in range(a + 1, len(idxs)):
                    cand_A.add((min(idxs[a], idxs[b]), max(idxs[a], idxs[b])))

    dnis_arr, sts_arr = df_w["dni_c"].values, df_w["dni_status"].values
    fulls_arr, cels_arr, mails_arr = df_w["m_full"].values, df_w["cel_c"].values, df_w["mail_c"].values
    ospas_raw_arr = df_w["organizacion_ospa"].apply(norm_ascii).values

    def dni_lvl(d1: str, st1: str, d2: str, st2: str) -> int:
        if not d1 or not d2 or d1 in DUMMY_DNIS or d2 in DUMMY_DNIS:
            return -1
        if d1 == d2:
            return 3
        if (len(d1) == 8 and len(d2) >= 12 and d1 in d2) or (len(d2) == 8 and len(d1) >= 12 and d2 in d1):
            return 2
        if len(d1) == 8 and len(d2) == 8:
            diffs = sum(a != b for a, b in zip(d1, d2))
            if diffs == 1:
                return 2
            if st1 == "NEEDS_REVIEW_7_DIGITS" and d1.startswith("0") and any(d2[:p] + d2[p + 1 :] == d1[1:] for p in range(8)):
                return 2
            if st2 == "NEEDS_REVIEW_7_DIGITS" and d2.startswith("0") and any(d1[:p] + d1[p + 1 :] == d2[1:] for p in range(8)):
                return 2
            if st1 == "NEEDS_REVIEW_9_DIGITS" and any(d1[:p] + d1[p + 1 :] == d2[:7] for p in range(8)):
                return 2
            if st2 == "NEEDS_REVIEW_9_DIGITS" and any(d2[:p] + d2[p + 1 :] == d1[:7] for p in range(8)):
                return 2
            if diffs == 2:
                return 1
        return 0

    base_A_feats = []
    for i, j in sorted(cand_A):
        dl = dni_lvl(dnis_arr[i], sts_arr[i], dnis_arr[j], sts_arr[j])
        ns = hungarian_name_sim(fulls_arr[i], fulls_arr[j]) if (fulls_arr[i] and fulls_arr[j]) else -1.0
        nl = -1 if ns < 0 else (3 if ns >= 0.85 else (2 if ns >= 0.65 else (1 if ns >= 0.45 else 0)))
        v1 = bool(re.match(r"^9\d{8}$", cels_arr[i])) and cels_arr[i] not in DUMMY_CELS
        v2 = bool(re.match(r"^9\d{8}$", cels_arr[j])) and cels_arr[j] not in DUMMY_CELS
        pl = -1 if not (v1 and v2) else (2 if cels_arr[i] == cels_arr[j] else (1 if sum(a != b for a, b in zip(cels_arr[i], cels_arr[j])) == 1 else 0))
        el = -1 if ("@" not in mails_arr[i] or "@" not in mails_arr[j] or len(mails_arr[i]) < 6 or len(mails_arr[j]) < 6) else (2 if mails_arr[i] == mails_arr[j] else (1 if ocr_lev_sim(mails_arr[i].split("@")[0], mails_arr[j].split("@")[0]) >= 0.80 else 0))
        base_A_feats.append((i, j, dl, nl, pl, el, ns))

    def run_track_A(ospa_cl_arr=None):
        rows = []
        for i, j, dl, nl, pl, el, ns in base_A_feats:
            if ospa_cl_arr is not None:
                o1, o2 = ospa_cl_arr[i], ospa_cl_arr[j]
                ol = -1 if (o1 < 0 or o2 < 0) else (1 if o1 == o2 else 0)
            else:
                ol = (1 if ocr_lev_sim(ospas_raw_arr[i], ospas_raw_arr[j]) >= 0.68 else 0) if (ospas_raw_arr[i] and ospas_raw_arr[j]) else -1
            rows.append((i, j, dl, nl, pl, el, ol, ns))
        gdf = pd.DataFrame(rows, columns=["i", "j", "dni_lvl", "nom_lvl", "cel_lvl", "mail_lvl", "ospa_lvl", "nom_sim"])
        cols_em = ["dni_lvl", "nom_lvl", "cel_lvl", "mail_lvl", "ospa_lvl"]
        p = np.where((gdf["dni_lvl"] >= 2) & ((gdf["nom_lvl"] >= 2) | (gdf["nom_lvl"] == -1)), 0.90, np.where((gdf["dni_lvl"] == -1) & (gdf["nom_lvl"] == 3), 0.75, 0.03)).astype(float)
        doms = {c: sorted(v for v in gdf[c].unique() if v != -1) for c in cols_em}
        for _ in range(25):
            pi = float(np.clip(p.mean(), 0.005, 0.45))
            lo = np.full(len(gdf), np.log(pi / (1.0 - pi)))
            for c in cols_em:
                vals = gdf[c].values
                obs = vals != -1
                K = len(doms[c])
                op, oq = p[obs].sum() + 0.5 * K, (1.0 - p[obs]).sum() + 0.5 * K
                iso = pava_inc([np.log(((p[vals == v].sum() + 0.5) / op) / (((1.0 - p[vals == v]).sum() + 0.5) / oq)) for v in doms[c]])
                for v, lv in zip(doms[c], iso):
                    lo[vals == v] += lv
            p = 1.0 / (1.0 + np.exp(-np.clip(lo, -25.0, 25.0)))
        gdf["llr"] = lo

        adj: dict[int, dict[int, float]] = defaultdict(dict)
        for _, r in gdf.iterrows():
            i, j = int(r["i"]), int(r["j"])
            w = float(r["llr"]) - 1.0
            if r["nom_sim"] >= 0 and r["nom_sim"] < 0.42 and r["mail_lvl"] <= 0:
                w = min(w, -10.0)
            both_ok = sts_arr[i] == "OK_8_DIGITS" and sts_arr[j] == "OK_8_DIGITS"
            if r["dni_lvl"] == 0 and both_ok and not (r["cel_lvl"] == 2 and r["nom_sim"] >= 0.90):
                w = min(w, -10.0)
            if r["nom_sim"] < 0 and r["dni_lvl"] < 3 and r["cel_lvl"] < 2:
                w = min(w, -6.0)
            if abs(w) > 0.05:
                adj[i][j] = adj[j][i] = w
        cl, mc, gc = exact_milp_cc(N, adj, milp_limit=24)
        return cl, adj, pi, mc, gc

    # --- Preparación Track B ---
    df_w["ospa_raw"] = df_w["organizacion_ospa"].apply(clean_ws)
    df_w["ospa_norm"] = df_w["organizacion_ospa"].apply(norm_ascii)
    df_w["ospa_exp"] = df_w["organizacion_ospa"].apply(expand_ospa)

    all_exps = sorted(set(df_w["ospa_exp"]) - {""})
    df_o = Counter(w for doc in all_exps for w in set(doc.split()))
    IDF = {w: float(np.log((len(all_exps) + 1.0) / (c + 1.0)) + 1.0) for w, c in df_o.items()}
    MAX_IDF = max(IDF.values())

    def acronym_entropy_sim(a: str, b: str) -> float:
        if a == b:
            return 1.0
        ac = re.sub(r"[^A-Z]", "", a.translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"})))
        bc = re.sub(r"[^A-Z]", "", b.translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"})))
        if not ac or not bc:
            return 0.0
        if ac == bc:
            return 0.96
        for pfx in GENERIC_ACRO_PREFIXES:
            if ac.startswith(pfx) and bc.startswith(pfx):
                sa, sb = ac[len(pfx) :], bc[len(pfx) :]
                if not sa and not sb:
                    return 0.95
                if not sa or not sb:
                    return 0.50 if abs(len(ac) - len(bc)) <= 1 else 0.25
                return float(0.15 + 0.85 * (ocr_lev_sim(sa, sb) ** 2))
        return ocr_lev_sim(ac, bc)

    def acronym_alignment_champ(acro: str, full_str: str) -> float:
        a = re.sub(r"[^A-Z]", "", acro.translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"})))
        words = [w for w in full_str.split() if len(w) >= 2 and not w.startswith("CAP_")]
        if len(a) < 4 or len(a) > 14 or len(words) < 2:
            return 0.0
        if a in words:
            return 0.96
        joined = "".join(words).translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"}))
        if abs(len(a) - len(joined)) <= 4 and ocr_lev_sim(a, joined) >= 0.72:
            return ocr_lev_sim(a, joined)
        a_vars = [a] + ([a.replace("DE", "", 1)] if "DE" in a[2:-2] and "DE" not in words else [])
        best = 0.0
        for av in a_vars:
            L, W = len(av), len(words)
            INF = 1e9
            dp = np.full((W + 1, L + 1), INF)
            dp[0, 0] = 0.0
            for wi in range(1, W + 1):
                word = words[wi - 1]
                idf_w = IDF.get(word, MAX_IDF) / MAX_IDF
                skip_c = 0.05 if word in FUNC_WORDS else (0.25 if word in BOILER else (0.25 + 1.05 * idf_w))
                is_last = wi == W
                for pos in range(L + 1):
                    if dp[wi - 1, pos] >= INF:
                        continue
                    base = dp[wi - 1, pos]
                    if base + skip_c < dp[wi, pos]:
                        dp[wi, pos] = base + skip_c
                    for k in range(1, min(4, len(word), L - pos) + 1):
                        c = sum((2.0 if (is_last or idf_w > 0.72) else 1.0) for t in range(k) if av[pos + t] != word[t])
                        if av[pos] != word[0]:
                            c += 1.4
                        if base + c < dp[wi, pos + k]:
                            dp[wi, pos + k] = base + c
                for pos in range(L):
                    if dp[wi, pos] + 1.25 < dp[wi, pos + 1]:
                        dp[wi, pos + 1] = dp[wi, pos] + 1.25
            if dp[W, L] < INF / 2:
                best = max(best, max(0.0, 1.0 - dp[W, L] / (0.88 * L)))
        return float(best)

    def classify_lvl(rn: str, en: str) -> str:
        if "@" in rn or re.match(r"^[\d\s\-./]+$", rn) or len(re.sub(r"[^A-Z]", "", rn)) < 3:
            return "NO_ES_OSPA_RUIDO"
        if rn in REGIONS_PLACES or en in REGIONS_PLACES:
            return "NO_ES_OSPA_LUGAR_PURO"
        if rn in GENERIC_ROLES or en in GENERIC_ROLES:
            return "NO_ES_OSPA_GENERICO"
        if PUBLIC_ENTITY_RE.search(en) or PUBLIC_ENTITY_RE.search(rn):
            return "ENTIDAD_PUBLICA"
        if FEDERATION_RE.search(en) or FEDERATION_RE.search(rn):
            return "FEDERACION_2DO_GRADO"
        return "OSPA_BASE"

    def detect_acronyms(exp_str: str) -> list[str]:
        toks = [t for t in exp_str.split() if not t.startswith("CAP_")]
        cands = []
        for t in toks:
            if 4 <= len(t) <= 14 and t not in BOILER and t not in TOPONYMS:
                v_ratio = sum(c in "AEIOU" for c in t) / len(t)
                has_dig = any(c.isdigit() for c in t) and any(c.isalpha() for c in t)
                if has_dig or len(toks) <= 2 or v_ratio < 0.36 or re.match(r"^(AA|AS|AP|SP|SU|GR|FI|CO|FE|AB|AE)[A-Z]{2,12}$", t):
                    if not re.search(r"(EROS|ITOS|ONES|ORES|ALES|ADOS|IDOS|TURA|MERO|ISTA|ARIO)$", t):
                        cands.append(t)
        return cands

    sub_o = df_w[df_w["ospa_norm"] != ""].copy()
    nodes_info = {}
    for rn, grp in sub_o.groupby("ospa_norm"):
        en = expand_ospa(rn)
        lvl = classify_lvl(rn, en)
        ub_s, cal_s = get_geo_pair(rn)
        if not ub_s:
            ub_s, cal_s = get_geo_pair(en)
        m_geos = []
        for _, r in grp.iterrows():
            u, c = get_geo_pair(r["ubicacion"])
            if not u:
                u, c = get_geo_pair(r["institucion"])
            if u:
                m_geos.append((u, c))
        if ub_s:
            ub_b, cal_b = ub_s, cal_s
        elif m_geos:
            m_geos.sort(key=lambda x: (-ub_spec(x[0]), -m_geos.count(x)))
            ub_b, cal_b = m_geos[0]
        else:
            ub_b, cal_b = "", ""
        ep_pairs = sorted(set((int(r["event_id"]), int(r["page"])) for _, r in grp.iterrows()), key=lambda x: (x[1], x[0]))
        nodes_info[rn] = {
            "raw_norm": rn, "raw_disp": grp["ospa_raw"].value_counts().index[0], "exp": en, "nivel": lvl,
            "acros": set(detect_acronyms(en)), "ub": ub_b, "cal": cal_b, "n_filas": len(grp),
            "row_idxs": grp.index.tolist(), "evs": set(grp["ev_canon"]), "ep_pairs": ep_pairs,
        }

    keys_o = sorted(nodes_info.keys())
    M = len(keys_o)
    valid_o_idxs = [i for i, k in enumerate(keys_o) if not nodes_info[k]["nivel"].startswith("NO_ES_OSPA")]

    vec_o = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=1)
    S_char_o = cosine_similarity(vec_o.fit_transform([nodes_info[keys_o[i]]["exp"] for i in valid_o_idxs]))
    base_cand_o: set[tuple[int, int]] = set()
    for a_p in range(len(valid_o_idxs)):
        i = valid_o_idxs[a_p]
        for b_p in np.where(S_char_o[a_p] >= 0.48)[0]:
            if b_p > a_p:
                base_cand_o.add((i, valid_o_idxs[b_p]))
    noise_g = defaultdict(list)
    for i, k in enumerate(keys_o):
        if nodes_info[k]["nivel"].startswith("NO_ES_OSPA"):
            noise_g[(nodes_info[k]["nivel"], nodes_info[k]["exp"])].append(i)
    for idxs in noise_g.values():
        for a in range(len(idxs)):
            for b in range(a + 1, len(idxs)):
                base_cand_o.add((idxs[a], idxs[b]))

    ospa_text_cache: dict[tuple[int, int], tuple[float, float, float]] = {}

    def get_ospa_text_score(i: int, j: int) -> tuple[float, float, float]:
        key = (i, j) if i < j else (j, i)
        if key in ospa_text_cache:
            return ospa_text_cache[key]
        ia, ib = nodes_info[keys_o[i]], nodes_info[keys_o[j]]
        e1, e2 = ia["exp"], ib["exp"]
        t1 = [w for w in e1.split() if w not in FUNC_WORDS and len(w) >= 2]
        t2 = [w for w in e2.split() if w not in FUNC_WORDS and len(w) >= 2]
        if not t1 or not t2:
            ospa_text_cache[key] = (-5.0, 0.0, 0.0)
            return ospa_text_cache[key]
        ac1, ac2 = ia["acros"], ib["acros"]
        top1, top2 = {t for t in t1 if t in TOPONYMS}, {t for t in t2 if t in TOPONYMS}
        leg1, leg2 = {t for t in t1 if t in LEGAL_FORMS}, {t for t in t2 if t in LEGAL_FORMS}
        cor1 = {t for t in t1 if t not in BOILER and t not in TOPONYMS and t not in ac1}
        cor2 = {t for t in t2 if t not in BOILER and t not in TOPONYMS and t not in ac2}

        def tic(w: str) -> float:
            bw = IDF.get(w, MAX_IDF)
            if w.startswith("CAP_"):
                return 1.8 * MAX_IDF
            return 0.35 * bw if w in BOILER else 1.35 * bw

        w1, w2 = np.array([tic(w) for w in t1]), np.array([tic(w) for w in t2])
        S = np.array([[acronym_entropy_sim(a, b) if (a in ac1 and b in ac2) else ocr_lev_sim(a, b) for b in t2] for a in t1])
        St = np.where(S >= 0.70, S, 0.0)
        ri, ci = linear_sum_assignment(-(St * np.minimum(w1[:, None], w2[None, :])))
        mw, ms = np.minimum(w1[ri], w2[ci]), St[ri, ci]
        s_sym = float(np.sum(mw * ms) / (0.5 * (w1.sum() + w2.sum())))
        s_cont = float(np.sum(mw * ms) / min(w1.sum(), w2.sum())) if min(len(t1), len(t2)) >= 2 else s_sym
        s_lex = 0.55 * s_sym + 0.45 * s_cont

        s_acr = 0.0
        for x in ac1:
            for y in ac2:
                s = acronym_entropy_sim(x, y)
                if s >= 0.72:
                    s_acr = max(s_acr, s)
        for x in ac1:
            s_acr = max(s_acr, acronym_alignment_champ(x, e2))
        for y in ac2:
            s_acr = max(s_acr, acronym_alignment_champ(y, e1))
        j1 = "".join(w for w in t1 if w not in TOPONYMS and not w.startswith("CAP_")).translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"}))
        j2 = "".join(w for w in t2 if w not in TOPONYMS and not w.startswith("CAP_")).translate(str.maketrans({"0": "O", "1": "I", "3": "B", "4": "A", "5": "S", "6": "G", "8": "B"}))
        if 5 <= len(j1) <= 15:
            for y in ac2:
                s_acr = max(s_acr, acronym_entropy_sim(j1, y))
            s_acr = max(s_acr, acronym_alignment_champ(j1, e2))
        if 5 <= len(j2) <= 15:
            for x in ac1:
                s_acr = max(s_acr, acronym_entropy_sim(j2, x))
            s_acr = max(s_acr, acronym_alignment_champ(j2, e1))

        pen = 0.0
        u1, c1, u2, c2 = ia["ub"], ia["cal"], ib["ub"], ib["cal"]
        if c1 and c2 and c1 != c2 and (u1[:2] != u2[:2] or (not u1.endswith("00") and not u2.endswith("00"))):
            pen += 6.0
        if top1 and top2 and not (top1 & top2) and max(ocr_lev_sim(x, y) for x in top1 for y in top2) < 0.78:
            pen += 4.5
        if ac1 and ac2 and max(acronym_entropy_sim(x, y) for x in ac1 for y in ac2) < 0.72 and s_acr < 0.75:
            pen += 5.5
        if cor1 and cor2 and max(ocr_lev_sim(x, y) for x in cor1 for y in cor2) < 0.68:
            pen += 4.5
        if (top1 & top2) and cor1 and cor2:
            um1 = [x for x in cor1 if max(ocr_lev_sim(x, y) for y in cor2) < 0.72]
            um2 = [y for y in cor2 if max(ocr_lev_sim(y, x) for x in cor1) < 0.72]
            if um1 and um2 and s_acr < 0.80:
                pen += 3.5
        if leg1 and leg2 and not (leg1 & leg2) and s_acr < 0.80 and ("COOPERATIVA" in (leg1 | leg2) or not (cor1 & cor2)):
            pen += 2.2
        w_base = 8.0 * (max(s_lex, 0.95 * s_acr) - 0.57) - pen
        ospa_text_cache[key] = (w_base, s_lex, s_acr)
        return ospa_text_cache[key]

    def run_track_B(actor_cl_arr):
        act_to_o = defaultdict(set)
        node_actors = {}
        for i in valid_o_idxs:
            acts = {actor_cl_arr[ridx] for ridx in nodes_info[keys_o[i]]["row_idxs"]}
            node_actors[i] = acts
            for a in acts:
                act_to_o[a].add(i)
        cand = set(base_cand_o)
        for iset in act_to_o.values():
            if 1 < len(iset) <= 12:
                il = sorted(iset)
                for x in range(len(il)):
                    for y in range(x + 1, len(il)):
                        cand.add((il[x], il[y]))
        adj_o: dict[int, dict[int, float]] = defaultdict(dict)
        edge_meta: dict[tuple[int, int], str] = {}
        for i, j in cand:
            ia, ib = nodes_info[keys_o[i]], nodes_info[keys_o[j]]
            if ia["nivel"] != ib["nivel"]:
                continue
            if ia["nivel"].startswith("NO_ES_OSPA"):
                if ia["exp"] == ib["exp"]:
                    adj_o[i][j] = adj_o[j][i] = 6.0
                    edge_meta[(min(i, j), max(i, j))] = "EXACTO"
                continue
            if ia["exp"] == ib["exp"]:
                adj_o[i][j] = adj_o[j][i] = 8.0
                edge_meta[(min(i, j), max(i, j))] = "EXPANSION_EXACTA"
                continue
            w_txt, s_lex, s_acr = get_ospa_text_score(i, j)
            sh_a = node_actors[i] & node_actors[j]
            if sh_a:
                aa = sum(1.0 / np.log2(2.0 + len(act_to_o[u])) for u in sh_a)
                s_aa = float(min(1.0, aa / max(np.sqrt(len(node_actors[i]) * len(node_actors[j])), 1.0)))
            else:
                s_aa = 0.0
            w = -3.0 if (s_aa > 0 and max(s_lex, s_acr) < 0.42) else (w_txt + 8.0 * (0.18 * s_aa))
            if abs(w) > 0.05:
                adj_o[i][j] = adj_o[j][i] = w
                edge_meta[(min(i, j), max(i, j))] = "SIGLA_ENTROPIA_DP" if s_acr >= max(s_lex, 0.70) else ("GRAFO_AA+LEX" if s_aa > 0 else "HUNGARO_IC_OCR")
        cl_o, mc, gc = exact_milp_cc(M, adj_o, milp_limit=24)
        row_ospa_cl = np.full(N, -1, dtype=int)
        for i in valid_o_idxs:
            for ridx in nodes_info[keys_o[i]]["row_idxs"]:
                row_ospa_cl[ridx] = cl_o[i]
        return cl_o, adj_o, edge_meta, row_ospa_cl, mc, gc

    # --- 2-PASS COLLECTIVE RESOLUTION (A1 -> B1 -> A2 -> B2) ---
    cl_A1, _, pi_A1, mc_A1, gc_A1 = run_track_A(None)
    print(f"[3/6] Pasada 1 Track A: {N} filas -> {len(set(cl_A1))} actores (pi={pi_A1:.4f}, MILP={mc_A1}, greedy={gc_A1})")

    cl_B1, _, _, row_ospa_B1, mc_B1, gc_B1 = run_track_B(cl_A1)
    print(f"[4/6] Pasada 1 Track B: {M} cadenas -> {len(set(cl_B1))} OSPAs (MILP={mc_B1}, greedy={gc_B1})")

    cl_A2, _, pi_A2, mc_A2, gc_A2 = run_track_A(row_ospa_B1)
    print(f"[5/6] Pasada 2 Track A (acoplado B1->A2): {len(set(cl_A2))} actores (pi={pi_A2:.4f}, MILP={mc_A2}, greedy={gc_A2})")

    cl_B2, adj_B2, meta_B2, _, mc_B2, gc_B2 = run_track_B(cl_A2)
    print(f"[6/6] Pasada 2 Track B (acoplado A2->B2): {len(set(cl_B2))} OSPAs (MILP={mc_B2}, greedy={gc_B2})")

    df_w["champ_actor_cid"] = cl_A2

    # ==========================================================================
    # EXPORTACIÓN CSV 1: validacion_actores_campeon.csv (MBR + MARCAS MANUALES)
    # ==========================================================================
    ref_lex: Counter[str] = Counter()
    char_bg: Counter[str] = Counter()
    for _, r in df_w[(df_w["estado_confianza"] == "VERIFICADO") & (df_w["observacion_visual"] == "OK")].iterrows():
        for col in ("ap_c", "am_c", "nom_c"):
            for t in tokenize_name(r[col]):
                if t.isalpha() and len(t) >= 2:
                    ref_lex[t] += 1
                    for k in range(len(t) - 1):
                        char_bg[t[k:k + 2]] += 1

    def has_gibberish(s: str) -> bool:
        for tok in tokenize_name(s):
            if not tok or tok in PARTICLES or len(tok) == 1:
                continue
            if re.search(r"\d", tok) or re.search(r"([A-Z])\1\1", tok) or re.search(r"[BCDFGHJKLMNPQRSTVWXYZ]{4,}", tok):
                return True
            if len(tok) >= 4 and not re.search(r"[AEIOU]", tok):
                return True
            if ref_lex[tok] == 0 and len(tok) >= 4 and sum(1 for k in range(len(tok) - 1) if char_bg[tok[k:k + 2]] == 0) >= 2:
                return True
        return False

    def lev_plain(a: str, b: str) -> float:
        if a == b:
            return 1.0
        if not a or not b:
            return 0.0
        m, n = len(a), len(b)
        prev = np.arange(n + 1, dtype=float)
        for i in range(1, m + 1):
            curr = np.empty(n + 1, dtype=float)
            curr[0] = i
            ca = a[i - 1]
            for j in range(1, n + 1):
                curr[j] = min(prev[j] + 1.0, curr[j - 1] + 1.0, prev[j - 1] + (0.0 if ca == b[j - 1] else 1.0))
            prev = curr
        return max(0.0, 1.0 - prev[n] / max(m, n))

    def mbr_consensus_name(grp: pd.DataFrame) -> tuple[str, str, str, float]:
        uniq: dict[tuple[str, str, str], list] = {}
        for _, gr in grp.iterrows():
            ap, am, nom = gr["m_ap"], gr["m_am"], gr["m_nom"]
            if not (ap or am or nom):
                continue
            full = f"{ap} {am} {nom}".strip()
            w = (1.6 if gr["estado_confianza"] == "VERIFICADO" else 1.0) * max(0.25, float(gr["m_parse_conf"]))
            if gr["observacion_visual"] == "OK":
                w *= 1.2
            if has_gibberish(full):
                w *= 0.35
            tup = (ap, am, nom)
            if tup not in uniq:
                uniq[tup] = [full, 0.0]
            uniq[tup][1] += w
        if not uniq:
            return "NA", "NA", "NA", 0.0
        if len(uniq) == 1:
            t0_u = next(iter(uniq))
            return t0_u[0] or "NA", t0_u[1] or "NA", t0_u[2] or "NA", 1.0
        tot_w = sum(v[1] for v in uniq.values())
        best_tup, best_sc = ("", "", ""), -1e9
        for tup, (full_i, wi) in uniq.items():
            ap, am, nom = tup
            exp_sim = sum(wj * lev_plain(full_i, full_j) for (_, (full_j, wj)) in uniq.items()) / tot_w
            comp = (0.12 if ap else 0.0) + (0.12 if am else 0.0) + (0.12 if nom else 0.0)
            lt = [t for t in tokenize_name(full_i) if t not in PARTICLES]
            lr = sum(1 for t in lt if ref_lex[t] > 0) / max(1, len(lt))
            gp = -0.35 if has_gibberish(full_i) else 0.0
            ip = -0.06 * sum(1 for t in lt if len(t) == 1)
            sc = exp_sim + 0.20 * (wi / tot_w) + comp + 0.15 * lr + gp + ip
            if sc > best_sc:
                best_sc, best_tup = sc, tup
        return best_tup[0] or "NA", best_tup[1] or "NA", best_tup[2] or "NA", float(uniq[best_tup][1] / tot_w)

    raw_dni_to_cids = defaultdict(set)
    for _, r in df_w.iterrows():
        d = r["dni_final"].strip()
        if len(d) == 8 and d not in DUMMY_DNIS:
            raw_dni_to_cids[d].add(int(r["champ_actor_cid"]))

    act_rows = []
    for _, grp in df_w.groupby("champ_actor_cid", sort=False):
        rids = grp["row_id"].tolist()
        ep_str = fmt_ep([(int(r["event_id"]), int(r["page"])) for _, r in grp.iterrows()])
        evs = sorted(set(grp["ev_canon"]))

        ok_dnis = grp.loc[(grp["dni_status"] == "OK_8_DIGITS") & (~grp["dni_c"].isin(DUMMY_DNIS)) & (grp["dni_c"].str.match(r"^\d{8}$")), "dni_c"].tolist()
        struct_dnis = grp.loc[(grp["dni_struct_note"].str.startswith(("DNI_EXTRAIDO", "DNI_SEPARADO"))) & (grp["dni_c"].str.match(r"^\d{8}$")), "dni_c"].tolist()
        if ok_dnis:
            dni_prop = Counter(ok_dnis).most_common(1)[0][0]
        elif struct_dnis:
            dni_prop = Counter(struct_dnis).most_common(1)[0][0]
        else:
            non_dummy = [x for x in grp["dni_c"] if x and x not in DUMMY_DNIS]
            dni_prop = Counter(non_dummy).most_common(1)[0][0] if non_dummy else "NA"

        statuses = sorted(set(grp["dni_status"]))
        ap_p, am_p, nom_p, dom = mbr_consensus_name(grp)
        avg_pconf = float(grp.loc[grp["m_full"] != "", "m_parse_conf"].mean()) if (grp["m_full"] != "").any() else 0.0

        alertas, metodos = set(), set()
        raw_dnis_in_grp = sorted(set(x.strip() for x in grp["dni_final"] if x.strip() and x.strip() not in DUMMY_DNIS))
        split_dnis = [d for d in raw_dnis_in_grp if len(raw_dni_to_cids.get(d, set())) > 1]
        if split_dnis:
            alertas.add(f"COLISION_DNI_SEPARADA({','.join(split_dnis)})")
            metodos.add("MILP_COLISION_SEPARADA")
        if len(raw_dnis_in_grp) > 1:
            metodos.add(f"MILP_RESCATE_DNI({','.join(raw_dnis_in_grp[:3])})")
            alertas.add("MULTIPLES_DNIS_UNIFICADOS_VERIFICAR")
        if (grp["dni_final"].str.strip() == "").any() and dni_prop != "NA":
            metodos.add("MILP_RESCATE_SIN_DNI")
            alertas.add("RESCATE_SIN_DNI_POR_EM")
        for sn in grp["dni_struct_note"]:
            if sn:
                alertas.add(sn)
                metodos.add(sn)

        all_adv = "; ".join(grp["advertencias"].tolist())
        if "apellido fuera del léxico de referencia" in all_adv:
            alertas.add("TXT_APELLIDO_FUERA_LEXICO_ORIG")
        if "nombre ausente" in all_adv:
            alertas.add("TXT_NOMBRE_AUSENTE_ORIG")
        if "tabla parcial sin cabecera" in all_adv:
            alertas.add("TXT_TABLA_PARCIAL_SIN_CABECERA")
        if any(s in {"NEEDS_REVIEW_7_DIGITS", "NEEDS_REVIEW_9_DIGITS"} for s in statuses):
            if ok_dnis:
                metodos.add("MILP_RESCATE_7_9_DIG")
                alertas.add("DNI_7o9_RESCATADO_CON_OK8")
            else:
                alertas.add("DNI_MUTADO_7o9_SIN_RESPALDO_PDF")
        if any(s.startswith("NEEDS_REVIEW_") and s not in {"NEEDS_REVIEW_7_DIGITS", "NEEDS_REVIEW_9_DIGITS"} for s in statuses) and not ok_dnis and not struct_dnis:
            alertas.add("DNI_ATIPICO_LONGITUD_PDF")
        if grp["dni_final"].str.strip().isin(DUMMY_DNIS).any():
            alertas.add("DNI_DUMMY_ALUCINADO")

        for rid in rids:
            if rid in row_v2_anoms:
                for tag in row_v2_anoms[rid].split("; "):
                    if tag and tag != "POSIBLE_COLISION_DNI_DISTINTAS_PERSONAS":
                        if tag in {"NOMBRE_EN_APELLIDO", "APELLIDO_EN_NOMBRES", "INVERSION_ROLES_ENTRE_FILAS", "DOS_APELLIDOS_EN_AP", "APELLIDO_COMPUESTO_ROTO", "TOKEN_DUPLICADO_AP_NOM", "DESBORDAMIENTO_O_COMA", "INICIAL_O_TRUNCADO", "VARIANTES_OCR_MISMO_DNI"} or tag.startswith(("DIGITOS_", "SIMBOLOS_", "NO_NOMBRE_")):
                            alertas.add(f"ORIG_{tag}")

        prop_full = " ".join(x for x in (ap_p, am_p, nom_p) if x != "NA")
        if not prop_full or (ap_p == "NA" and nom_p == "NA"):
            alertas.add("PROPUESTA_NOMBRE_AUSENTE_PDF")
        elif ap_p == "NA" or nom_p == "NA":
            alertas.add("PROPUESTA_INCOMPLETA_AP_O_NOM")
        elif am_p == "NA":
            alertas.add("PROPUESTA_SIN_APELLIDO_MATERNO")
        if has_gibberish(prop_full):
            alertas.add("TXT_OCR_GIBBERISH_EN_PROPUESTA")
        if (grp["m_tmpl"] == "OVERFLOW").any():
            alertas.add("DESBORDAMIENTO_MULTIPERSONA_PDF")
        if avg_pconf < 0.80 and prop_full:
            alertas.add(f"BAJA_CONFIANZA_PARSEO({avg_pconf:.2f})")
        if any(t in NOISE_LEX for t in tokenize_name(prop_full)):
            alertas.add("TXT_POSIBLE_NO_NOMBRE_EN_PROPUESTA")

        raw_tuples = Counter((norm_ascii(r["ap_c"]) or "NA", norm_ascii(r["am_c"]) or "NA", norm_ascii(r["nom_c"]) or "NA") for _, r in grp.iterrows())
        if (ap_p, am_p, nom_p) != raw_tuples.most_common(1)[0][0]:
            metodos.add("REPARSEADO_SEMI_MARKOV")
            alertas.add("NOMBRE_REPARSEADO_VERIFICAR")
        if not metodos:
            metodos.add("MILP_EXACTO" if len(grp) > 1 else "UNICO_DIRECTO")
        elif len(grp) > 1 and not any(m.startswith("MILP") for m in metodos):
            metodos.add("MILP_EXACTO")

        crit_t = {"DNI_MUTADO_7o9_SIN_RESPALDO_PDF", "DNI_ATIPICO_LONGITUD_PDF", "DNI_DUMMY_ALUCINADO", "PROPUESTA_NOMBRE_AUSENTE_PDF", "DESBORDAMIENTO_MULTIPERSONA_PDF", "TXT_OCR_GIBBERISH_EN_PROPUESTA", "TXT_POSIBLE_NO_NOMBRE_EN_PROPUESTA", "MULTIPLES_DNIS_UNIFICADOS_VERIFICAR", "RUC20_JURIDICA_NO_ES_DNI"}
        med_t = {"PROPUESTA_INCOMPLETA_AP_O_NOM", "NOMBRE_REPARSEADO_VERIFICAR", "RESCATE_SIN_DNI_POR_EM", "DNI_7o9_RESCATADO_CON_OK8", "DNI_EXTRAIDO_DE_RUC10_SUNAT", "DNI_SEPARADO_DE_CONCAT17_CON_CEL", "DNI_SEPARADO_DE_CONCAT16_CON_CEL8", "TXT_NOMBRE_AUSENTE_ORIG"}
        is_crit = bool(alertas & crit_t) or any(a.startswith(("COLISION_DNI_SEPARADA", "BAJA_CONFIANZA_PARSEO", "ORIG_DESBORDAMIENTO", "ORIG_DIGITOS_", "ORIG_NO_NOMBRE_", "ORIG_SIMBOLOS_")) for a in alertas)
        has_oov_unv = ("TXT_APELLIDO_FUERA_LEXICO_ORIG" in alertas) and not (grp["estado_confianza"] == "VERIFICADO").any()
        is_med = bool(alertas & med_t) or has_oov_unv or any(a.startswith(("ORIG_NOMBRE_EN_APELLIDO", "ORIG_APELLIDO_EN_NOMBRES", "ORIG_INVERSION", "ORIG_DOS_APELLIDOS", "ORIG_APELLIDO_COMPUESTO", "ORIG_TOKEN_DUPLICADO")) for a in alertas)
        is_low = bool(alertas - {"TXT_TABLA_PARCIAL_SIN_CABECERA"})

        if is_crit:
            prio, req = "1_CRITICA_PDF", "SI"
        elif is_med:
            prio, req = "2_MEDIA_TEXTO_OCR", "SI"
        elif is_low:
            prio, req = "3_BAJA_VERIFICAR", "SI"
        else:
            prio, req = "4_OK_AUTO_RESUELTO", "NO"

        v_cnt = Counter(f"AP:{r['ap_c'].upper() or '-'} | AM:{r['am_c'].upper() or '-'} | NOM:{r['nom_c'].upper() or '-'}" for _, r in grp.iterrows())
        vars_str = " || ".join(f"{v} ({c}x)" if c > 1 else v for v, c in v_cnt.most_common())
        crudos = []
        for cv in grp["texto_crudo"]:
            c_cl = clean_ws(cv)[:95]
            if c_cl and c_cl not in crudos:
                crudos.append(c_cl)
            if len(crudos) == 2:
                break

        act_rows.append({
            "id_evento_pagina": ep_str, "requiere_revision": req, "prioridad_triage": prio,
            "dni_propuesto": dni_prop, "dni_status_origen": " | ".join(statuses),
            "ap_propuesto": ap_p, "am_propuesto": am_p, "nom_propuesto": nom_p,
            "n_filas": len(grp), "n_eventos_estimados": len(evs),
            "confianza_parseo": round(avg_pconf, 3), "consenso_grupo": round(dom, 3),
            "metodo_resolucion": "; ".join(sorted(metodos)),
            "alerta_revision_manual": "; ".join(sorted(alertas)) if alertas else "OK",
            "row_ids": " | ".join(rids), "variantes_nombre_unificadas": vars_str,
            "texto_crudo_muestra": " || ".join(crudos) if crudos else "NA",
            "decision_humana": "",
        })

    df_act_out = pd.DataFrame(act_rows).sort_values(
        ["prioridad_triage", "n_filas", "dni_propuesto", "ap_propuesto"], ascending=[True, False, True, True]
    ).reset_index(drop=True)
    df_act_out.insert(0, "actor_id_propuesto", [f"ACT_{i+1:04d}" for i in range(len(df_act_out))])
    df_act_out.to_csv(out_actores, index=False, encoding="utf-8-sig")

    # ==========================================================================
    # EXPORTACIÓN CSV 2: validacion_ospas_campeon.csv (MEDOIDE PENALIZADO + MARGEN)
    # ==========================================================================
    row_dni_clean = df_w["dni_c"].values
    cl_o_groups = defaultdict(list)
    for i, cid in enumerate(cl_B2):
        cl_o_groups[cid].append(i)

    def is_ospa_gibberish(s: str) -> bool:
        for t in s.split():
            if len(t) >= 4 and not t.startswith("CAP_"):
                if re.search(r"\d", t) or re.search(r"([A-Z])\1\1", t) or re.search(r"[BCDFGHJKLMNPQRSTVWXYZ]{5,}", t):
                    return True
        return False

    osp_rows = []
    for idxs in cl_o_groups.values():
        idxs_set = set(idxs)
        infos = [nodes_info[keys_o[i]] for i in idxs]
        lvl = Counter(x["nivel"] for x in infos).most_common(1)[0][0]
        n_filas = sum(x["n_filas"] for x in infos)
        all_evs = sorted(set().union(*(x["evs"] for x in infos)))
        ep_str = fmt_ep([p for x in infos for p in x["ep_pairs"]])
        dnis_set = sorted(set(row_dni_clean[ridx] for x in infos for ridx in x["row_idxs"] if len(row_dni_clean[ridx]) == 8 and row_dni_clean[ridx] not in DUMMY_DNIS))

        acro_cnt: Counter[str] = Counter()
        for x in infos:
            for a in x["acros"]:
                if a.isalpha() and 4 <= len(a) <= 13:
                    acro_cnt[a] += x["n_filas"]
        sigla = acro_cnt.most_common(1)[0][0] if acro_cnt else ""

        def score_medoid(x) -> float:
            s = x["exp"]
            toks = s.split()
            sc = x["n_filas"] * 6.0 + (22.0 if len(toks) >= 3 else (10.0 if len(toks) == 2 else 0.0))
            sc -= sum(1 for t in toks if len(t) == 1) * 15.0
            if any(re.search(r"\d", t) and not t.startswith("CAP_") for t in toks):
                sc -= 18.0
            if is_ospa_gibberish(s):
                sc -= 20.0
            if len(s) > 125:
                sc -= 8.0
            return sc + min(len(s), 85) * 0.12

        best_x = max(infos, key=score_medoid)
        canon = best_x["exp"].replace("CAP_10_20", "10-20")
        if sigla and sigla not in canon.split():
            canon = f"{sigla} - {canon}"

        ubs = [x["ub"] for x in infos if x["ub"]]
        if ubs:
            ubs.sort(key=lambda c: (-ub_spec(c), -ubs.count(c)))
            ub_f = ubs[0]
        else:
            ub_f = "NA"

        if len(idxs) > 1:
            int_ws = [adj_B2[i][j] for a, i in enumerate(idxs) for j in idxs[a + 1 :] if j in adj_B2.get(i, {})]
            min_int_w = float(min(int_ws)) if int_ws else 0.0
            methods = sorted(set(meta_B2.get((min(i, j), max(i, j)), "MILP_EXACTO") for a, i in enumerate(idxs) for j in idxs[a + 1 :] if (min(i, j), max(i, j)) in meta_B2))
        else:
            min_int_w, methods = 9.9, ["UNICO"]
        ext_ws = [w for i in idxs for j, w in adj_B2.get(i, {}).items() if j not in idxs_set]
        max_ext_w = float(max(ext_ws)) if ext_ws else -9.9

        alertas_o = []
        if lvl.startswith("NO_ES_OSPA"):
            alertas_o.append(lvl)
        if len(idxs) > 1:
            alertas_o.append(f"FUSION_MULTIVARIANTE({len(idxs)}_vars)")
            if min_int_w < 1.2:
                alertas_o.append(f"FUSION_DEBIL_REVISAR(w={min_int_w:.2f})")
        if ext_ws and max_ext_w > -0.8:
            alertas_o.append(f"VECINO_CERCANO_NO_FUSIONADO(w={max_ext_w:.2f})")
        if is_ospa_gibberish(best_x["exp"]) or sum(1 for t in best_x["exp"].split() if len(t) == 1) >= 2:
            alertas_o.append("TXT_OCR_SOSPECHOSO_EN_NOMBRE")
        if not lvl.startswith("NO_ES_OSPA") and ub_f == "NA":
            alertas_o.append("SIN_UBIGEO_INFERIDO")

        if lvl.startswith("NO_ES_OSPA"):
            triage, req = "3_AUTO_DESCARTAR_NO_OSPA", "SI"
        elif ("TXT_OCR_SOSPECHOSO_EN_NOMBRE" in alertas_o) or (len(idxs) > 1 and min_int_w < 1.2) or (ext_ws and max_ext_w > -0.8):
            triage, req = "1_REVISION_FRONTERA_O_TEXTO", "SI"
        elif len(idxs) > 1:
            triage, req = "2_FUSION_ALTA_CONF_VERIFICAR", "SI"
        else:
            triage, req = "4_OK_UNICO_SEPARADO", "NO"

        infos_s = sorted(infos, key=lambda x: (-x["n_filas"], x["raw_norm"]))
        vars_s = " || ".join(f"{x['raw_disp']} ({x['n_filas']}x)" if x["n_filas"] > 1 else x["raw_disp"] for x in infos_s)

        osp_rows.append({
            "id_evento_pagina": ep_str, "requiere_revision": req, "estado_triage": triage,
            "nivel_propuesto": lvl, "sigla_propuesta": sigla or "NA",
            "nombre_canonico_propuesto": canon, "n_variantes": len(infos),
            "n_filas": n_filas, "n_eventos_estimados": len(all_evs),
            "ubigeo_reniec_inferido": ub_f, "metodo_clustering": "; ".join(methods),
            "min_peso_interno": round(min_int_w, 2) if len(idxs) > 1 else "NA",
            "max_peso_externo": round(max_ext_w, 2) if ext_ws else "NA",
            "alerta_revision_manual": "; ".join(alertas_o) if alertas_o else "OK",
            "dnis_respaldo": " | ".join(dnis_set[:8]) + (f" (+{len(dnis_set)-8})" if len(dnis_set) > 8 else "") if dnis_set else "NA",
            "variantes_unificadas": vars_s, "decision_humana": "",
        })

    df_osp_out = pd.DataFrame(osp_rows)
    df_osp_out["_ord"] = df_osp_out.apply(
        lambda r: 4 if r["nivel_propuesto"].startswith("NO_ES_OSPA") else (1 if r["estado_triage"] == "1_REVISION_FRONTERA_O_TEXTO" else (2 if r["estado_triage"] == "2_FUSION_ALTA_CONF_VERIFICAR" else 3)),
        axis=1,
    )
    df_osp_out = df_osp_out.sort_values(["_ord", "n_filas", "n_variantes"], ascending=[True, False, False]).drop(columns=["_ord"]).reset_index(drop=True)

    oids, cr, cd = [], 1, 1
    for _, r in df_osp_out.iterrows():
        if r["nivel_propuesto"].startswith("NO_ES_OSPA"):
            oids.append(f"DESC_{cd:03d}")
            cd += 1
        else:
            oids.append(f"OSPA_{cr:04d}")
            cr += 1
    df_osp_out.insert(0, "ospa_id_propuesto", oids)
    df_osp_out.to_csv(out_ospas, index=False, encoding="utf-8-sig")

    print(f"\nExportado {out_actores}: {len(df_act_out)} actores | {out_ospas}: {len(df_osp_out)} clústeres ({time.time() - t0:.1f}s total)")

def parse_dec(s: str) -> Optional[dict]:
    s = str(s).strip()
    if not s:
        return None
    try:
        return json.loads(s)
    except Exception:
        return None

def xl_safe(val):
    if not isinstance(val, str):
        return val
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", val)

def infer_reniec_ubigeo_gold(text: str) -> str:
    t = norm_ascii(text)
    if not t:
        return ""
    for pat, _, ub, _ in GEO_TABLE:
        if re.search(pat, t):
            return ub
    return ""

def geo_from_text_and_inei(text: str, inei_code: str = "", ub_reniec: str = "") -> Tuple[str, str, str]:
    t = norm_ascii(text)
    inei_m, ub_m, cal_m = "", "", ""
    if t:
        for pat, ic, uc, cc in GEO_TABLE:
            if re.search(pat, t):
                inei_m, ub_m, cal_m = ic, uc, cc
                break
    if ub_reniec and ub_reniec != "NA" and re.match(r"^\d{6}$", ub_reniec):
        if ub_m and ub_m[:2] == ub_reniec[:2]:
            return RENIEC_TO_INEI.get(ub_m[:2], ""), ub_m, cal_m
        return RENIEC_TO_INEI.get(ub_reniec[:2], ""), ub_reniec, ub_reniec
    if inei_code and inei_code in INEI_TO_RENIEC:
        if ub_m and inei_m == inei_code:
            return inei_code, ub_m, cal_m
        r2 = INEI_TO_RENIEC[inei_code]
        return inei_code, f"{r2}0000", f"{r2}0000"
    if inei_m:
        return inei_m, ub_m, cal_m
    return "", "", ""

def best_ubigeo(codes: List[str]) -> str:
    valid = [c for c in codes if c and c != "NA" and re.match(r"^\d{6}$", c)]
    if not valid:
        return "NA"
    max_s = max(ub_spec(c) for c in valid)
    top = [c for c in valid if ub_spec(c) == max_s]
    return Counter(top).most_common(1)[0][0]

def clean_email(raw_e: str) -> str:
    e = clean_ws(raw_e).lstrip("'").lower().replace(" ", "").replace(",", ".")
    if not e or "@" not in e:
        return ""
    if "\n" in e:
        e = e.split("\n")[0]
    for pat, rep in DOMAIN_FIXES:
        e = re.sub(pat, rep, e)
    e = e.rstrip(".")
    return e if EMAIL_RE.match(e) else ""

def clean_mobile(raw_c: str) -> str:
    d = re.sub(r"\D", "", clean_ws(raw_c))
    if re.match(r"^519\d{8}$", d):
        d = d[2:]
    return d if (re.match(r"^9\d{8}$", d) and d not in DUMMY_CELS) else ""

def clean_cargo_v2(raw_cg: str) -> str:
    """Normaliza cargo preservando cargos largos reales (ej. SECRETARIO GENERAL ...) y rechazando nombres de OSPA o ruido."""
    s = norm_ascii(raw_cg)
    if not s or "@" in s or re.match(r"^[\d\s\-./]+$", s) or len(s) < 3:
        return ""
    if re.match(r"^(ASOCIACION|GREMIO|SINDICATO|COOPERATIVA|OSPA|FEDERACION)\b", s):
        return ""
    for pat, canon in CARGO_MAP:
        if re.search(pat, s):
            return canon
    return s if len(s) <= 100 else ""

def clean_inst(raw_in: str) -> str:
    s = norm_ascii(raw_in)
    if not s or "@" in s or re.match(r"^[\d\s\-./]+$", s) or len(s) < 3 or len(s) > 70:
        return ""
    if s in {"LIMA", "AREQUIPA", "PISCO", "PIURA", "TACNA", "MOQUEGUA", "ICA", "SAN ANDRES", "LIMA (CENTRO)", "CALLAO", "PUCUSANA", "ILO", "MATARANI", "TUMBES", "LAMBAYEQUE", "ANCASH"}:
        return ""
    return s

def valid_max_len(vals: List[str]) -> str:
    clean_v = [v for v in vals if v and v != "NA"]
    if not clean_v:
        return "NA"
    non_init = [v for v in clean_v if not re.search(r"\b[A-Z]\.?$", v)]
    pool = non_init if non_init else clean_v
    return max(pool, key=lambda x: (len(x), clean_v.count(x)))

def align_pair_subs(a: str, b: str) -> List[Tuple[str, str]]:
    m, n = len(a), len(b)
    dp = np.zeros((m + 1, n + 1), dtype=int)
    for i in range(m + 1):
        dp[i, 0] = i
    for j in range(n + 1):
        dp[0, j] = j
    for i in range(1, m + 1):
        for j in range(1, n + 1):
            c = 0 if a[i - 1] == b[j - 1] else 1
            dp[i, j] = min(dp[i - 1, j] + 1, dp[i, j - 1] + 1, dp[i - 1, j - 1] + c)
    if dp[m, n] == 0 or dp[m, n] / max(m, n) > 0.35:
        return []
    subs: List[Tuple[str, str]] = []
    i, j = m, n
    while i > 0 and j > 0:
        c = 0 if a[i - 1] == b[j - 1] else 1
        if dp[i, j] == dp[i - 1, j - 1] + c:
            if c == 1:
                subs.append((a[i - 1], b[j - 1]) if a[i - 1] < b[j - 1] else (b[j - 1], a[i - 1]))
            i -= 1
            j -= 1
        elif dp[i, j] == dp[i - 1, j] + 1:
            i -= 1
        else:
            j -= 1
    return subs

class OCRSimilarity:
    def __init__(self, df_raw: pd.DataFrame):
        costs = dict(BASE_OCR_COST)
        emp_sub: Counter = Counter()
        for _, grp in df_raw[df_raw["dni_status"] == "OK_8_DIGITS"].groupby("dni_final"):
            if len(grp) < 2:
                continue
            for col in ("apellido_paterno", "apellido_materno", "nombres"):
                toks = sorted(set(t for s in grp[col] for t in tokenize_name(s) if len(t) >= 4 and t.isalpha()))
                for i in range(len(toks)):
                    for j in range(i + 1, len(toks)):
                        for pr in align_pair_subs(toks[i], toks[j]):
                            emp_sub[pr] += 1
        for pair, cnt in emp_sub.items():
            if cnt >= 2:
                prior = BASE_OCR_COST.get(pair, 1.0)
                emp_c = max(0.22, 0.72 - 0.14 * np.log1p(cnt))
                w_e = cnt / (cnt + 3.0)
                costs[pair] = round((1.0 - w_e) * prior + w_e * emp_c, 3)
        self.costs = costs
        self._cache: Dict[Tuple[str, str], float] = {}

    def sim(self, a: str, b: str) -> float:
        if a == b:
            return 1.0
        if not a or not b:
            return 0.0
        k = (a, b) if a < b else (b, a)
        if k in self._cache:
            return self._cache[k]
        m, n = len(a), len(b)
        if abs(m - n) / max(m, n) > 0.65:
            self._cache[k] = 0.0
            return 0.0
        prev = np.arange(n + 1, dtype=float)
        for i in range(1, m + 1):
            curr = np.empty(n + 1, dtype=float)
            curr[0] = i
            ca = a[i - 1]
            for j in range(1, n + 1):
                cb = b[j - 1]
                sc = 0.0 if ca == cb else self.costs.get((ca, cb) if ca < cb else (cb, ca), 1.0)
                curr[j] = min(prev[j] + 1.0, curr[j - 1] + 1.0, prev[j - 1] + sc)
            prev = curr
        res = max(0.0, 1.0 - prev[n] / max(m, n))
        self._cache[k] = res
        return res

def expand_org_cross(s: str) -> str:
    s = norm_ascii(s)
    if not s:
        return ""
    s = re.sub(r"\[DUDOSO\]", " ", s)
    s = re.sub(r"^PRESIDENTE\s+DE\s+LA\s+", "", s)
    s = re.sub(r"\b10\s*[-./]\s*20\b", " CAP_10_20 ", s)
    s = re.sub(r"\b26920\b", " LEY_26920 ", s)
    s = re.sub(r'[.,;:"\'`()/\-–—]+', " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    reps = [
        (r"\bASOC\b|\bASOCIAC\b|\bAS\b|\bASO\b", "ASOCIACION"), (r"\bPESC\b|\bPESCAD\b", "PESCADORES"),
        (r"\bART\b|\bARTES\b|\bARTESANAL\b", "ARTESANALES"), (r"\bARM\b|\bARMAD\b", "ARMADORES"),
        (r"\bGREM\b", "GREMIO"), (r"\bSIND\b|\bSINDIC\b", "SINDICATO"), (r"\bCOOP\b|\bCOOPERAT\b", "COOPERATIVA"),
        (r"\bFED\b", "FEDERACION"), (r"\bINTEGR\b", "INTEGRACION"), (r"\bPROD\b", "PRODUCTORES"),
        (r"\bPROP\b", "PROPIETARIOS"), (r"\bEMB\b", "EMBARCACIONES"), (r"\bNAC\b", "NACIONAL"),
        (r"\bCHD\b", "CONSUMO HUMANO DIRECTO"), (r"\bCH\b", "CONSUMO HUMANO"), (r"\bPTO\b", "PUERTO"),
        (r"\bCAL\b", "CALETA"), (r"\bDIST\b", "DISTRITO"), (r"\bPROV\b", "PROVINCIA"), (r"\bREG\b", "REGION"),
        (r"\bMACRO\s+SUR\b", "MACROSUR"), (r"\bBOLICHO\b|\bBOLICHITO\b", "BOLICHITOS"), (r"\bLTDA\b", ""),
    ]
    for pat, rep in reps:
        s = re.sub(pat, rep, s)
    return re.sub(r"\s+", " ", s).strip()

def is_true_acronym_tok(t: str) -> bool:
    if not (4 <= len(t) <= 14) or not t.isalpha():
        return False
    if t in BOILER or t in TOPONYMS or t in PUBLIC_AGENCIES or t in NON_ACRONYM_WORDS:
        return False
    if re.search(r"(EROS|ITOS|ONES|ORES|ALES|ADOS|IDOS|TURA|MERO|ISTA|ARIO|CION|MIENTO|ISMO|ENZA|ENDE)$", t):
        return False
    vr = sum(c in "AEIOU" for c in t) / len(t)
    return (vr < 0.36) or bool(re.match(r"^(AA|AS|AP|SP|SU|GR|FI|CO|FE|AB|AE|AD|AM|AN|FR|SO|AR|AT)[A-Z]{2,12}$", t))

def detect_acros_strict(exp_str: str, explicit_sig: str = "") -> Set[str]:
    cands: Set[str] = set()
    if explicit_sig and explicit_sig != "NA":
        for t in norm_ascii(re.sub(r"[.,;:/\-()]+", " ", explicit_sig)).split():
            if is_true_acronym_tok(t) or (len(t) == 3 and t not in {"SUR", "MAR", "RIO", "SAN", "LOS", "LAS", "DEL", "DPA", "SOL", "PAZ"}):
                cands.add(t)
    for t in (x for x in exp_str.split() if not x.startswith(("CAP_", "LEY_"))):
        if is_true_acronym_tok(t):
            cands.add(t)
    return cands

def run_gold_fases_5_a_7(
    raw_pdf24_csv: str,
    val_eventos_csv: str,
    val_actores_csv: str,
    val_ospas_csv: str,
    pg_actores_csv: str,
    pg_orgs_csv: str,
    output_dir: str = ".",
    excel_filename: str = "base_integrada_gold_avisa-v2.xlsx",
) -> None:
    t0 = time.time()
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    df_raw = pd.read_csv(raw_pdf24_csv, dtype=str, keep_default_na=False)
    df_ev_res = pd.read_csv(val_eventos_csv, dtype=str, keep_default_na=False)
    df_act_res = pd.read_csv(val_actores_csv, dtype=str, keep_default_na=False)
    df_osp_res = pd.read_csv(val_ospas_csv, dtype=str, keep_default_na=False)
    df_pg_a = pd.read_csv(pg_actores_csv, dtype=str, keep_default_na=False)
    df_pg_o = pd.read_csv(pg_orgs_csv, dtype=str, keep_default_na=False)

    ocr = OCRSimilarity(df_raw)
    raw_by_rid = df_raw.set_index("row_id").to_dict("index")

    # ------------------------------------------------------------------
    # 1. dim_eventos (VLM-RESUELTO + METADATOS DETECTADOS ORIGINALES)
    # ------------------------------------------------------------------
    raw_ev_to_canon: Dict[str, str] = {}
    dim_ev_rows = []
    for _, r in df_ev_res.iterrows():
        ecid = r["evento_canonico_propuesto"].strip()
        d = parse_dec(r["decision_humana"])
        cr = (d.get("columnas_resueltas") or {}) if d else {}
        epc = (d.get("estados_por_campo") or {}) if d else {}
        rec = d.get("recomendacion", "aprobado_directo") if d else "aprobado_directo"
        conf = float(d.get("confianza_promedio", 1.0)) if d else 1.0

        f_vlm, f_orig = clean_ws(cr.get("fecha_propuesta", "")), clean_ws(r["fecha_propuesta"])
        if f_vlm and re.match(r"^\d{4}-\d{2}-\d{2}$", f_vlm):
            fecha_fin = f_vlm
        elif epc.get("fecha_propuesta") == "no_resuelto":
            fecha_fin = "NA"
        elif f_orig and re.match(r"^\d{4}-\d{2}-\d{2}$", f_orig) and "2015-01-01" <= f_orig <= "2026-12-31":
            fecha_fin = f_orig
        else:
            fecha_fin = "NA"

        l_vlm, l_orig = clean_ws(cr.get("lugar_propuesto", "")), clean_ws(r["lugar_propuesto"])
        if l_vlm:
            lugar_fin = l_vlm
        elif epc.get("lugar_propuesto") == "no_resuelto":
            lugar_fin = "NA"
        elif l_orig and "KIEV" not in norm_ascii(l_orig):
            lugar_fin = l_orig
        else:
            lugar_fin = "NA"

        t_vlm, t_orig = clean_ws(cr.get("tema_propuesto", "")), clean_ws(r["tema_propuesto"])
        if t_vlm:
            tema_fin = t_vlm
        elif epc.get("tema_propuesto") == "no_resuelto":
            tema_fin = "NA"
        elif t_orig:
            tema_fin = t_orig
        else:
            tema_fin = "NA"

        eids_orig = [x.strip() for x in r["event_ids_origen"].split("|") if x.strip()]
        for eid in eids_orig:
            raw_ev_to_canon[eid] = ecid

        dim_ev_rows.append(
            {
                "evento_canonico_id": ecid,
                "event_ids_origen": " | ".join(eids_orig),
                "id_evento_pagina": r["id_evento_pagina"],
                "paginas": r["paginas"],
                "fecha_evento": fecha_fin,
                "lugar_evento": lugar_fin,
                "tema_evento": tema_fin,
                "local_codigo": clean_ws(r.get("local_codigo", "")) or "NA",
                "local_nombre": clean_ws(r.get("local_nombre", "")) or "NA",
                "vlm_recomendacion": rec,
                "vlm_confianza": round(conf, 3),
                "alerta_origen": r["alerta"],
                "fechas_detectadas_origen": r["fechas_detectadas"],
                "lugares_detectados_origen": r["lugares_detectados"],
                "temas_detectados_origen": r["temas_detectados"],
            }
        )
    dim_eventos = pd.DataFrame(dim_ev_rows)

    # ------------------------------------------------------------------
    # 2. dim_ospas BASE (VLM + POST-VLM RE-CONSOLIDACIÓN + 0 TRUNCAMIENTOS)
    # ------------------------------------------------------------------
    osp_resolved_rows = []
    raw_ospa_norm_to_vlm_idx: Dict[str, int] = {}

    for idx, r in df_osp_res.iterrows():
        d = parse_dec(r["decision_humana"])
        cr = (d.get("columnas_resueltas") or {}) if d else {}
        epc = (d.get("estados_por_campo") or {}) if d else {}
        rec = d.get("recomendacion", "aprobado_directo") if d else "aprobado_directo"
        lvl = clean_ws(cr.get("nivel_propuesto", "")) or clean_ws(r["nivel_propuesto"])
        nom = clean_ws(cr.get("nombre_canonico_propuesto", "")) or clean_ws(r["nombre_canonico_propuesto"])
        sig = clean_ws(cr.get("sigla_propuesta", ""))
        if not sig:
            sig = "" if epc.get("sigla_propuesta") in ("no_resuelto", "no_aplica", "sin_dato") else clean_ws(r["sigla_propuesta"])
        sig_norm = norm_ascii(sig)
        if sig_norm in {"DPA", "OSPA", "NA", "S/N", "NINGUNO"} or sig_norm in NON_ACRONYM_WORDS:
            sig_norm = ""
        nom_norm = norm_ascii(nom)
        variants = []
        for part in r["variantes_unificadas"].split("||"):
            p_clean = re.sub(r"\s*\(\d+x\)$", "", part.strip()).strip()
            pn = norm_ascii(p_clean)
            if pn:
                variants.append(p_clean)
                raw_ospa_norm_to_vlm_idx[pn] = idx
        ub_fin = best_ubigeo([infer_reniec_ubigeo_gold(nom), clean_ws(r["ubigeo_reniec_inferido"])])
        osp_resolved_rows.append(
            {
                "orig_idx": idx, "orig_ospa_id": r["ospa_id_propuesto"], "nivel": lvl,
                "nombre": nom.upper(), "nom_norm": nom_norm, "sigla": sig_norm, "ubigeo": ub_fin,
                "n_filas_orig": int(r["n_filas"]), "vlm_rec": rec, "variants": variants,
            }
        )

    osp_res_df = pd.DataFrame(osp_resolved_rows)
    real_mask = ~osp_res_df["nivel"].str.startswith("NO_ES_OSPA")
    real_idxs = osp_res_df.index[real_mask].tolist()

    par_o = {i: i for i in real_idxs}

    def find_o(x: int) -> int:
        while par_o[x] != x:
            par_o[x] = par_o[par_o[x]]
            x = par_o[x]
        return x

    def union_o(x: int, y: int) -> None:
        rx, ry = find_o(x), find_o(y)
        if rx != ry:
            par_o[ry] = rx

    by_nom: Dict[Tuple[str, str], List[int]] = defaultdict(list)
    by_sig: Dict[Tuple[str, str], List[int]] = defaultdict(list)
    for i in real_idxs:
        row = osp_res_df.loc[i]
        by_nom[(row["nivel"], row["nom_norm"])].append(i)
        if row["sigla"] and len(row["sigla"]) >= 4 and row["sigla"].isalpha():
            by_sig[(row["nivel"], row["sigla"])].append(i)
    for grp_d in (by_nom, by_sig):
        for idxs in grp_d.values():
            for j in idxs[1:]:
                u1, u2 = osp_res_df.loc[idxs[0], "ubigeo"], osp_res_df.loc[j, "ubigeo"]
                if not (u1 != "NA" and u2 != "NA" and u1[:2] != u2[:2]):
                    union_o(idxs[0], j)

    ospa_groups: Dict[int, List[int]] = defaultdict(list)
    for i in real_idxs:
        ospa_groups[find_o(i)].append(i)

    sorted_og = sorted(ospa_groups.values(), key=lambda g: -sum(osp_res_df.loc[i, "n_filas_orig"] for i in g))
    orig_ospa_idx_to_gold_id: Dict[int, str] = {}
    gold_ospa_meta: Dict[str, dict] = {}
    for rank, g in enumerate(sorted_og, start=1):
        gid = f"OSPA_{rank:04d}"
        sub = osp_res_df.loc[g]
        best_r = sub.loc[max(g, key=lambda i: (int(len(osp_res_df.loc[i, "nombre"].split()) >= 3), osp_res_df.loc[i, "n_filas_orig"], len(osp_res_df.loc[i, "nombre"])))]
        sigs = [x for x in sub["sigla"] if x]
        all_vars = list(dict.fromkeys(v for vl in sub["variants"] for v in vl))
        for i in g:
            orig_ospa_idx_to_gold_id[i] = gid
        gold_ospa_meta[gid] = {
            "ospa_id": gid,
            "nombre_canonico": best_r["nombre"],
            "sigla": Counter(sigs).most_common(1)[0][0] if sigs else "NA",
            "nivel_organizacional": Counter(sub["nivel"]).most_common(1)[0][0],
            "ubigeo_reniec": best_ubigeo(sub["ubigeo"].tolist()),
            "ospa_ids_origen": " | ".join(sub["orig_ospa_id"].tolist()),
            "variantes_unificadas": " || ".join(all_vars),  # 100% sin truncar
            "n_variantes": len(all_vars),
            "vlm_recomendacion": Counter(sub["vlm_rec"]).most_common(1)[0][0],
        }

    # ------------------------------------------------------------------
    # 3. ACTORES (VLM + POST-VLM RE-MERGE + CUARENTENA EXPANDIDA 21 COLS)
    # ------------------------------------------------------------------
    def hung_name_simple(s1: str, s2: str) -> float:
        t1 = [w for w in tokenize_name(s1) if len(w) >= 2 and w not in PARTICLES]
        t2 = [w for w in tokenize_name(s2) if len(w) >= 2 and w not in PARTICLES]
        if not t1 or not t2:
            return 0.0
        S = np.array([[ocr.sim(a, b) for b in t2] for a in t1])
        ri, ci = linear_sum_assignment(-S)
        return float(np.sum(S[ri, ci]) / min(len(t1), len(t2)))

    act_resolved = []
    quarantine_act_rids: Dict[str, str] = {}

    for _, r in df_act_res.iterrows():
        d = parse_dec(r["decision_humana"])
        cr = (d.get("columnas_resueltas") or {}) if d else {}
        epc = (d.get("estados_por_campo") or {}) if d else {}
        rec = d.get("recomendacion", "aprobado_directo") if d else "aprobado_directo"
        motivo = d.get("motivo_recomendacion", "") if d else ""
        conf = float(d.get("confianza_promedio", 1.0)) if d else 1.0
        rids = [x.strip() for x in r["row_ids"].split("|") if x.strip()]

        dni_vlm, dni_orig = clean_ws(cr.get("dni_propuesto", "")), clean_ws(r["dni_propuesto"])
        if dni_vlm and re.match(r"^\d{8}$", dni_vlm) and dni_vlm not in DUMMY_DNIS:
            dni_fin, dni_conf = dni_vlm, "VLM_VERIFICADO_8DIG"
        elif epc.get("dni_propuesto") in ("no_resuelto", "no_aplica"):
            dni_fin, dni_conf = "", "SIN_DNI_VLM"
        elif dni_orig and re.match(r"^\d{8}$", dni_orig) and dni_orig not in DUMMY_DNIS:
            dni_fin, dni_conf = dni_orig, "OK_8DIG_ORIG"
        else:
            dni_fin, dni_conf = "", "DNI_ATIPICO_O_VACIO"

        ap_fin = norm_ascii(cr.get("ap_propuesto", "")) or ("" if epc.get("ap_propuesto") in ("no_resuelto", "no_aplica") else norm_ascii(r["ap_propuesto"]))
        am_fin = norm_ascii(cr.get("am_propuesto", "")) or ("" if epc.get("am_propuesto") in ("no_resuelto", "no_aplica") else norm_ascii(r["am_propuesto"]))
        nom_fin = norm_ascii(cr.get("nom_propuesto", "")) or ("" if epc.get("nom_propuesto") in ("no_resuelto", "no_aplica") else norm_ascii(r["nom_propuesto"]))

        desac = (d.get("desacuerdos_entre_paginas") or {}) if d else {}
        if isinstance(desac, dict) and nom_fin and re.search(r"\b[A-Z]\.?$", nom_fin) and isinstance(desac.get("nom_propuesto"), list):
            prefix = nom_fin.split()[0]
            full_cands = [norm_ascii(x) for x in desac["nom_propuesto"] if norm_ascii(x).startswith(prefix) and not re.search(r"\b[A-Z]\.?$", norm_ascii(x)) and len(norm_ascii(x)) > len(nom_fin)]
            if full_cands:
                nom_fin = max(full_cands, key=len)

        full_fin = re.sub(r"\s+", " ", f"{ap_fin} {am_fin} {nom_fin}".strip())
        is_false_or_blank = bool(re.search(r"(completamente en blanco|falso actor|sin nombre|fila.*vac[ií]a|solo.*firma)", motivo, flags=re.IGNORECASE))
        if (not full_fin) or (is_false_or_blank and len(rids) == 1 and not (ap_fin and nom_fin)):
            for rid in rids:
                quarantine_act_rids[rid] = f"VLM_QUARANTINE({rec}): {motivo[:110] or 'SIN_NOMBRE_NI_IDENTIDAD'}"
            continue
        act_resolved.append(
            {
                "orig_act_id": r["actor_id_propuesto"], "rids": rids, "n_rids": len(rids),
                "dni": dni_fin, "dni_conf": dni_conf, "ap": ap_fin, "am": am_fin, "nom": nom_fin,
                "full": full_fin, "vlm_rec": rec, "vlm_conf": conf,
            }
        )

    act_res_df = pd.DataFrame(act_resolved)
    M_A = len(act_res_df)
    par_a = list(range(M_A))

    def find_a(x: int) -> int:
        while par_a[x] != x:
            par_a[x] = par_a[par_a[x]]
            x = par_a[x]
        return x

    def union_a(x: int, y: int) -> None:
        rx, ry = find_a(x), find_a(y)
        if rx != ry:
            par_a[ry] = rx

    by_vdni: Dict[str, List[int]] = defaultdict(list)
    for i, r in act_res_df.iterrows():
        if r["dni"]:
            by_vdni[r["dni"]].append(i)
    kept_collision_dnis: Set[str] = set()
    for d_key, idxs in by_vdni.items():
        if len(idxs) < 2:
            continue
        for a in range(len(idxs)):
            for b in range(a + 1, len(idxs)):
                i, j = idxs[a], idxs[b]
                ri, rj = act_res_df.loc[i], act_res_df.loc[j]
                sm = hung_name_simple(ri["full"], rj["full"])
                s_ap = ocr.sim(ri["ap"], rj["ap"]) if (ri["ap"] and rj["ap"]) else 0.0
                s_am = ocr.sim(ri["am"], rj["am"]) if (ri["am"] and rj["am"]) else 0.0
                s_nom = hung_name_simple(ri["nom"], rj["nom"]) if (ri["nom"] and rj["nom"]) else 0.0
                if sm >= 0.56 or (s_ap >= 0.78 and (s_am >= 0.65 or s_nom >= 0.65)) or (s_nom >= 0.78 and (s_ap >= 0.65 or s_am >= 0.65)):
                    union_a(i, j)
                else:
                    kept_collision_dnis.add(d_key)

    by_3part: Dict[Tuple[str, str, str], List[int]] = defaultdict(list)
    for i, r in act_res_df.iterrows():
        if r["ap"] and r["am"] and r["nom"] and len(r["ap"]) >= 3 and len(r["am"]) >= 3 and len(r["nom"]) >= 3:
            by_3part[(r["ap"], r["am"], r["nom"])].append(i)
    for idxs in by_3part.values():
        if len(idxs) < 2:
            continue
        for a in range(len(idxs)):
            for b in range(a + 1, len(idxs)):
                i, j = idxs[a], idxs[b]
                d1, d2 = act_res_df.loc[i, "dni"], act_res_df.loc[j, "dni"]
                if (not d1) or (not d2) or (d1 == d2) or (len(d1) == 8 and len(d2) == 8 and sum(x != y for x, y in zip(d1, d2)) <= 1):
                    union_a(i, j)

    act_groups: Dict[int, List[int]] = defaultdict(list)
    for i in range(M_A):
        act_groups[find_a(i)].append(i)

    # Cuarentena expandida (21 columnas, texto_crudo_completo sin truncar)
    quar_rows = []
    for _, r in df_raw[df_raw["observacion_visual"].isin(["FILA_VACIA", "ILEGIBLE"])].iterrows():
        quar_rows.append(
            {
                "row_id": r["row_id"], "page": int(r["page"]), "event_id_origen": r["event_id"],
                "evento_canonico_id": raw_ev_to_canon.get(r["event_id"], r["event_id"]),
                "motivo_cuarentena": f"ORIGEN_{r['observacion_visual']}",
                "observacion_visual": r["observacion_visual"], "estado_confianza": r["estado_confianza"],
                "dni_origen": r["dni_final"], "dni_status": r["dni_status"],
                "apellido_paterno_origen": r["apellido_paterno"], "apellido_materno_origen": r["apellido_materno"],
                "nombres_origen": r["nombres"], "cargo_origen": r["cargo"],
                "organizacion_ospa_origen": r["organizacion_ospa"], "institucion_origen": r["institucion"],
                "ubicacion_origen": r["ubicacion"], "correo_origen": r["correo"],
                "celular_origen": r["celular_final"], "tiene_firma": r["tiene_firma"],
                "texto_crudo_completo": r["texto_crudo"], "advertencias_origen": r["advertencias"],
            }
        )
    for rid, reason in quarantine_act_rids.items():
        r = raw_by_rid[rid]
        quar_rows.append(
            {
                "row_id": rid, "page": int(r["page"]), "event_id_origen": r["event_id"],
                "evento_canonico_id": raw_ev_to_canon.get(r["event_id"], r["event_id"]),
                "motivo_cuarentena": reason,
                "observacion_visual": r["observacion_visual"], "estado_confianza": r["estado_confianza"],
                "dni_origen": r["dni_final"], "dni_status": r["dni_status"],
                "apellido_paterno_origen": r["apellido_paterno"], "apellido_materno_origen": r["apellido_materno"],
                "nombres_origen": r["nombres"], "cargo_origen": r["cargo"],
                "organizacion_ospa_origen": r["organizacion_ospa"], "institucion_origen": r["institucion"],
                "ubicacion_origen": r["ubicacion"], "correo_origen": r["correo"],
                "celular_origen": r["celular_final"], "tiene_firma": r["tiene_firma"],
                "texto_crudo_completo": r["texto_crudo"], "advertencias_origen": r["advertencias"],
            }
        )
    quarantine_df = pd.DataFrame(quar_rows).sort_values(["page", "row_id"]).reset_index(drop=True)

    # ------------------------------------------------------------------
    # 4. FASES 5 Y 6: UBIGEO RENIEC + fact_asistencias + dim_actores + dim_ospas
    # ------------------------------------------------------------------
    sorted_ag = sorted(
        act_groups.values(),
        key=lambda g: (-sum(act_res_df.loc[i, "n_rids"] for i in g), act_res_df.loc[g[0], "dni"] or "ZZZ", act_res_df.loc[g[0], "full"]),
    )
    fact_rows, dim_actor_rows = [], []

    for rank_a, g in enumerate(sorted_ag, start=1):
        aid = f"ACT_G{rank_a:04d}"
        sub_a = act_res_df.loc[g]
        all_rids = sorted(set(rid for rl in sub_a["rids"] for rid in rl))

        # DNI sin regla len(): consenso ponderado por soporte de filas y verificación VLM
        dni_w: Counter = Counter()
        for _, r in sub_a.iterrows():
            if r["dni"]:
                dni_w[r["dni"]] += r["n_rids"] * (2 if r["dni_conf"] == "VLM_VERIFICADO_8DIG" else 1)
        dni_f = dni_w.most_common(1)[0][0] if dni_w else "NA"

        good_sub = sub_a[sub_a["vlm_rec"].isin(["auto_ok", "aprobado_directo", "parcial"])]
        if len(good_sub) == 0:
            good_sub = sub_a

        def pick_surname(sub_df: pd.DataFrame, col: str) -> str:
            cnt: Counter = Counter()
            for _, rr in sub_df.iterrows():
                v = rr[col]
                if v and len(v) >= 2:
                    cnt[v] += rr["n_rids"]
            if not cnt:
                for _, rr in sub_df.iterrows():
                    if rr[col]:
                        cnt[rr[col]] += rr["n_rids"]
            if not cnt:
                return "NA"
            top_c = cnt.most_common(1)[0][1]
            return max([k for k, c in cnt.items() if c == top_c], key=len)

        ap_f = pick_surname(good_sub, "ap")
        am_f = pick_surname(good_sub, "am")
        nom_f = valid_max_len([v for v in good_sub["nom"] if v and len(v) <= 35])

        ub_cands, ospa_base_list, ospa_all_list = [], [], []
        cargos_c, insts_c, emails_c, mobs_c = [], [], [], []
        ev_sess: Counter = Counter()

        for rid in all_rids:
            rr = raw_by_rid[rid]
            ev_c = raw_ev_to_canon.get(rr["event_id"], rr["event_id"])
            ev_sess[ev_c] += 1

            onorm = norm_ascii(rr["organizacion_ospa"])
            oid_g = "NA"
            if onorm and onorm in raw_ospa_norm_to_vlm_idx:
                vi = raw_ospa_norm_to_vlm_idx[onorm]
                if vi in orig_ospa_idx_to_gold_id:
                    oid_g = orig_ospa_idx_to_gold_id[vi]
                    ospa_all_list.append(oid_g)
                    if gold_ospa_meta[oid_g]["nivel_organizacional"] == "OSPA_BASE":
                        ospa_base_list.append(oid_g)

            # Fase 5: UBIGEO RENIEC estricto (NUNCA desde lugar_evento)
            u1 = infer_reniec_ubigeo_gold(rr["ubicacion"])
            u2 = (gold_ospa_meta[oid_g]["ubigeo_reniec"] if oid_g != "NA" and gold_ospa_meta[oid_g]["ubigeo_reniec"] != "NA" else "") or infer_reniec_ubigeo_gold(rr["organizacion_ospa"])
            u3 = infer_reniec_ubigeo_gold(rr["institucion"])
            u4 = infer_reniec_ubigeo_gold(rr["cargo"]) or infer_reniec_ubigeo_gold(f"{rr['apellido_paterno']} {rr['apellido_materno']} {rr['nombres']}")
            ur = best_ubigeo([u1, u2, u3, u4])
            if ur != "NA":
                ub_cands.append(ur)

            cg = clean_cargo_v2(rr["cargo"])
            if cg:
                cargos_c.append(cg)
            ins = clean_inst(rr["institucion"])
            if ins:
                insts_c.append(ins)
            em = clean_email(rr["correo"]) or clean_email(rr["institucion"]) or clean_email(rr["organizacion_ospa"]) or clean_email(rr["cargo"])
            if em:
                emails_c.append(em)
            mb = clean_mobile(rr["celular_final"]) or clean_mobile(rr["correo"]) or clean_mobile(rr["ubicacion"])
            if mb:
                mobs_c.append(mb)

            fact_rows.append(
                {
                    "row_id": rid, "actor_id": aid, "evento_canonico_id": ev_c, "ospa_id_declarada": oid_g,
                    "page": int(rr["page"]), "event_id_origen": rr["event_id"],
                    "numero_fila": clean_ws(rr["numero_fila"]) if "../" not in rr["numero_fila"] else "NA",
                    "tiene_firma": rr["tiene_firma"],
                }
            )

        ub_actor = best_ubigeo(ub_cands)
        ospa_pri = Counter(ospa_base_list).most_common(1)[0][0] if ospa_base_list else (Counter(ospa_all_list).most_common(1)[0][0] if ospa_all_list else "NA")
        ospas_sec = sorted(set(ospa_all_list) - {ospa_pri})
        reuniones_obj = {"reuniones": {f"reunion{k}": {"id_evento": ev_id, "asistencias": int(cnt)} for k, (ev_id, cnt) in enumerate(sorted(ev_sess.items()), start=1)}}

        dim_actor_rows.append(
            {
                "actor_id": aid, "dni_final": dni_f, "dni_confiabilidad": Counter(sub_a["dni_conf"]).most_common(1)[0][0],
                "colision_dni_plantilla": dni_f in kept_collision_dnis,
                "apellido_paterno": ap_f, "apellido_materno": am_f, "nombres": nom_f,
                "nombre_completo": " ".join(x for x in [ap_f, am_f, nom_f] if x != "NA") or "NA",
                "cargo": valid_max_len(cargos_c), "ospa_id_principal": ospa_pri,
                "ospas_secundarias": " | ".join(ospas_sec) if ospas_sec else "NA",
                "institucion": valid_max_len(insts_c), "ubigeo_reniec": ub_actor,
                "correo": valid_max_len(emails_c), "celular_final": Counter(mobs_c).most_common(1)[0][0] if mobs_c else "NA",
                "total_asistencias_filas": len(all_rids), "eventos_asistidos_total": len(ev_sess),
                "reuniones": json.dumps(reuniones_obj, ensure_ascii=False),
                "actor_ids_origen": " | ".join(sub_a["orig_act_id"].tolist()),
                "vlm_recomendacion": Counter(sub_a["vlm_rec"]).most_common(1)[0][0],
                "vlm_confianza": round(float(sub_a["vlm_conf"].mean()), 3),
            }
        )

    fact_asistencias = pd.DataFrame(fact_rows).sort_values(["page", "row_id"]).reset_index(drop=True)
    dim_actores = pd.DataFrame(dim_actor_rows)

    ev_stats = fact_asistencias.groupby("evento_canonico_id").agg(
        total_asistencias=("row_id", "count"),
        actores_unicos=("actor_id", "nunique"),
        total_firmas=("tiene_firma", lambda s: int((s == "True").sum())),
        ospas_distintas=("ospa_id_declarada", lambda s: s[s != "NA"].nunique()),
    ).reset_index()
    dim_eventos = dim_eventos.merge(ev_stats, on="evento_canonico_id", how="left")
    for c in ("total_asistencias", "actores_unicos", "total_firmas", "ospas_distintas"):
        dim_eventos[c] = dim_eventos[c].fillna(0).astype(int)

    ospa_ev_sets = fact_asistencias[fact_asistencias["ospa_id_declarada"] != "NA"].groupby("ospa_id_declarada")["evento_canonico_id"].apply(set).to_dict()
    ospa_act_sets = fact_asistencias[fact_asistencias["ospa_id_declarada"] != "NA"].groupby("ospa_id_declarada")["actor_id"].apply(set).to_dict()
    ospa_row_cnts = fact_asistencias[fact_asistencias["ospa_id_declarada"] != "NA"].groupby("ospa_id_declarada").size().to_dict()
    actor_ub_map = dict(zip(dim_actores["actor_id"], dim_actores["ubigeo_reniec"]))

    dim_ospa_rows = []
    for gid, m in gold_ospa_meta.items():
        evs_o = sorted(ospa_ev_sets.get(gid, set()))
        acts_o = ospa_act_sets.get(gid, set())
        if len(evs_o) == 0:
            continue
        ub_o = m["ubigeo_reniec"]
        if ub_o == "NA" and acts_o:
            ub_o = best_ubigeo([actor_ub_map.get(a, "NA") for a in acts_o])
        dim_ospa_rows.append(
            {
                "ospa_id": gid, "nombre_canonico": m["nombre_canonico"], "sigla": m["sigla"],
                "nivel_organizacional": m["nivel_organizacional"], "ubigeo_reniec": ub_o,
                "eventos_ospa_total": len(evs_o), "ids_eventos_ospa": " | ".join(evs_o),
                "miembros_unicos": len(acts_o), "total_asistencias_filas": int(ospa_row_cnts.get(gid, 0)),
                "n_variantes": m["n_variantes"], "ospa_ids_origen": m["ospa_ids_origen"],
                "variantes_unificadas": m["variantes_unificadas"], "vlm_recomendacion": m["vlm_recomendacion"],
            }
        )
    dim_ospas = pd.DataFrame(dim_ospa_rows).sort_values(["eventos_ospa_total", "miembros_unicos", "ospa_id"], ascending=[False, False, True]).reset_index(drop=True)

    # ------------------------------------------------------------------
    # 5. FASE 7A: INDICADOR ADAPTATIVO DE PARTICIPATIVIDAD (EB + OTSU 1D)
    # ------------------------------------------------------------------
    valid_dates = pd.to_datetime(dim_eventos.loc[dim_eventos["fecha_evento"] != "NA", "fecha_evento"])
    max_date = valid_dates.max()
    lam = np.log(2.0) / 365.25  # vida media = 12 meses
    ev_weight = {
        r["evento_canonico_id"]: (1.0 if r["fecha_evento"] == "NA" else float(np.exp(-lam * max(0.0, (max_date - pd.to_datetime(r["fecha_evento"])).days))))
        for _, r in dim_eventos.iterrows()
    }
    actor_ev_sets = fact_asistencias.groupby("actor_id")["evento_canonico_id"].apply(set).to_dict()

    part_calc = []
    for _, r in dim_actores.iterrows():
        aid = r["actor_id"]
        a_evs = actor_ev_sets.get(aid, set())
        k_tot = len(a_evs)
        k_tot_w = sum(ev_weight.get(e, 1.0) for e in a_evs)
        oid = r["ospa_id_principal"]
        if oid != "NA" and oid in ospa_ev_sets:
            o_evs = ospa_ev_sets[oid]
            inter = sorted(a_evs & o_evs)
            missed = sorted(o_evs - a_evs)
            k_o, n_o, m_o = len(inter), len(o_evs), len(missed)
            k_o_w = sum(ev_weight.get(e, 1.0) for e in inter)
            n_o_w = sum(ev_weight.get(e, 1.0) for e in o_evs)
        else:
            missed, k_o, n_o, m_o, k_o_w, n_o_w = [], 0, 0, 0, 0.0, 0.0
        part_calc.append({"actor_id": aid, "ospa_id": oid, "k_tot": k_tot, "k_tot_w": k_tot_w, "k_o": k_o, "n_o": n_o, "m_o": m_o, "missed_ids": missed, "k_o_w": k_o_w, "n_o_w": n_o_w})

    pdf_p = pd.DataFrame(part_calc)
    sub_eb = pdf_p[pdf_p["n_o"] >= 2]
    p_bar = float(sub_eb["k_o_w"].sum() / sub_eb["n_o_w"].sum()) if sub_eb["n_o_w"].sum() > 0 else 0.30
    M_prior = float(sub_eb["n_o_w"].median()) if len(sub_eb) > 0 else 3.0
    alpha0, beta0 = p_bar * M_prior, (1.0 - p_bar) * M_prior
    pdf_p["p_eb"] = np.where(pdf_p["n_o_w"] > 0, (pdf_p["k_o_w"] + alpha0) / (pdf_p["n_o_w"] + alpha0 + beta0), p_bar)
    p99_kw = float(np.percentile(pdf_p["k_tot_w"], 99))
    pdf_p["s_int"] = np.clip(np.log1p(np.maximum(pdf_p["k_tot_w"] - 1.0, 0.0)) / np.log1p(max(p99_kw - 1.0, 1.0)), 0.0, 1.0)
    pdf_p["score"] = 0.60 * pdf_p["p_eb"] + 0.40 * pdf_p["s_int"]

    elig_scores = np.sort(pdf_p.loc[pdf_p["k_tot"] >= 2, "score"].values)
    tau_otsu, best_bvar = float(np.median(elig_scores)), -1.0
    for t in np.unique(elig_scores)[:-1]:
        g1, g2 = elig_scores[elig_scores <= t], elig_scores[elig_scores > t]
        if len(g1) < 5 or len(g2) < 5:
            continue
        bvar = (len(g1) / len(elig_scores)) * (len(g2) / len(elig_scores)) * ((g1.mean() - g2.mean()) ** 2)
        if bvar > best_bvar:
            best_bvar, tau_otsu = bvar, float(t)

    pdf_p["alta_part"] = (pdf_p["k_tot"] >= 2) & (pdf_p["score"] >= tau_otsu)
    dim_actores["alta_participacion"] = pdf_p["alta_part"].values
    dim_actores["score_participatividad"] = pdf_p["score"].round(3).values
    dim_actores["participatividad"] = [
        json.dumps(
            {
                "alta_participacion": bool(r["alta_part"]),
                "score_participatividad": round(float(r["score"]), 3),
                "umbral_dinamico_aplicado": round(tau_otsu, 3),
                "eventos_asistidos_total": int(r["k_tot"]),
                "eventos_efectivos_vigencia": round(float(r["k_tot_w"]), 2),
                "ospa_id": r["ospa_id"] if r["ospa_id"] != "NA" else None,
                "eventos_ospa_asistidos": int(r["k_o"]) if r["ospa_id"] != "NA" else None,
                "eventos_ospa_no_asistidos": int(r["m_o"]) if r["ospa_id"] != "NA" else None,
                "ids_eventos_ospa_no_asistidos": r["missed_ids"] if r["ospa_id"] != "NA" else [],
                "tasa_ospa_cruda": round(float(r["k_o"] / r["n_o"]), 3) if r["n_o"] > 0 else None,
                "tasa_ospa_bayesiana": round(float(r["p_eb"]), 3),
            },
            ensure_ascii=False,
        )
        for _, r in pdf_p.iterrows()
    ]

    # ------------------------------------------------------------------
    # 6. FASE 7B: CORRELACIÓN COLECTIVA 3 PASADAS GOLD <-> POSTGRESQL
    # ------------------------------------------------------------------
    sur_c, nom_c, X_t, y_t = Counter(), Counter(), [], []
    for _, r in dim_actores.iterrows():
        if r["apellido_paterno"] != "NA" and r["apellido_materno"] != "NA" and r["nombres"] != "NA":
            for t in tokenize_name(r["apellido_paterno"]) + tokenize_name(r["apellido_materno"]):
                if t not in PARTICLES and len(t) >= 2 and t.isalpha():
                    sur_c[t] += 1; X_t.append(t); y_t.append(1)
            for t in tokenize_name(r["nombres"]):
                if t not in PARTICLES and len(t) >= 2 and t.isalpha():
                    nom_c[t] += 1; X_t.append(t); y_t.append(0)
    vec_nm = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True, min_df=1)
    clf_nm = LogisticRegression(C=2.5, max_iter=500, class_weight="balanced").fit(vec_nm.fit_transform(X_t), y_t)
    _psc: Dict[str, float] = {}

    def p_sur_t(t: str) -> float:
        if t not in _psc:
            pc = float(clf_nm.predict_proba(vec_nm.transform([t]))[0, 1])
            cs, cn = sur_c[t], nom_c[t]
            ct = cs + cn
            _psc[t] = float(np.clip((ct / (ct + 2.5)) * ((cs + 0.5) / (ct + 1.0) if ct else 0.5) + (2.5 / (ct + 2.5)) * pc, 0.01, 0.99))
        return _psc[t]

    def split_pg_nm(raw_nm: str) -> Tuple[str, str, str]:
        s = re.split(r"\s*—\s*|\s+-\s+", clean_ws(raw_nm), maxsplit=1)[0]
        s = re.sub(r"\s*\([^)]+\)\s*", " ", s)
        s = re.sub(r"^(Congresista|Presidente|Presidenta|Alcalde|Ing\.|Lic\.|Dr\.|Dra\.|Sr\.|Sra\.|Abog\.)\s+", "", s, flags=re.IGNORECASE)
        seq = tokenize_name(s)
        if len(seq) < 2:
            return "", "", " ".join(seq)
        if len(seq) == 2:
            return seq[1], "", seq[0]

        def em(t: str, role: str) -> float:
            if t in PARTICLES:
                return -0.1 if role in ("AP", "AM") else -2.2
            if len(t) == 1:
                return -0.8 if role in ("AM", "NOM") else -2.5
            ps = p_sur_t(t)
            return float(np.log(ps)) if role in ("AP", "AM") else float(np.log(1.0 - ps))

        def sg(seg: List[str], role: str) -> float:
            sc = sum(em(t, role) for t in seg)
            if role in ("AP", "AM"):
                if len(seg) == 1 and seg[0] in PARTICLES:
                    sc -= 5.0
                elif len(seg) == 2:
                    sc += 2.6 if (seg[0] in {"DE", "DEL", "LA", "LOS", "LAS", "SAN", "SANTA"} and seg[1] not in PARTICLES) else -3.8
                elif len(seg) == 3:
                    sc += 3.5 if (seg[0] == "DE" and seg[1] in {"LA", "LOS", "LAS"}) else -7.0
                elif len(seg) > 3:
                    sc -= 10.0
            else:
                sc += 0.25 if len(seg) == 1 else (0.40 if len(seg) == 2 else -1.0)
            return sc

        m = len(seq)
        cands = []
        for i in range(1, m - 1):
            for j in range(i + 1, min(i + 4, m)):
                if m - j > 3:
                    continue
                cands.append((sg(seq[:i], "NOM") + sg(seq[i:j], "AP") + sg(seq[j:], "AM") + 1.5, " ".join(seq[i:j]), " ".join(seq[j:]), " ".join(seq[:i])))
        for i in range(1, min(4, m - 1)):
            for j in range(i + 1, min(i + 4, m)):
                cands.append((sg(seq[:i], "AP") + sg(seq[i:j], "AM") + sg(seq[j:], "NOM") - 1.5, " ".join(seq[:i]), " ".join(seq[i:j]), " ".join(seq[j:])))
        cands.sort(key=lambda x: -x[0])
        return cands[0][1], cands[0][2], cands[0][3]

    pg_p = df_pg_a[df_pg_a["naturaleza"] == "persona"].copy().reset_index(drop=True)
    pg_p_clean = []
    for _, r in pg_p.iterrows():
        rd = r["dni"].strip()
        mobs: List[str] = []
        if len(rd) == 8 and rd.isdigit() and rd not in DUMMY_DNIS:
            dni_c = rd
        elif len(rd) in (6, 7) and rd.isdigit():
            dni_c = rd.zfill(8)
        elif len(rd) == 9 and rd.startswith("9") and rd.isdigit():
            dni_c = ""; mobs.append(rd)
        else:
            dni_c = ""
        for col in ("telefono", "telefono_raw_ficha", "telefono_contacto_ficha", "telefono_contacto_actor"):
            v = r[col].strip()
            if not v:
                continue
            digits = re.sub(r"\D", "", v)
            if not dni_c and re.match(r"^[0-8]\d{7}$", digits):
                dni_c = digits; continue
            for m in re.findall(r"(?:\+?51)?(9\d{8})", re.sub(r"[\-\s()]", "", v)):
                if m not in DUMMY_CELS and m not in mobs:
                    mobs.append(m)
        e1 = r["email"].strip().lower().replace(",", ".").replace(" ", "")
        e2 = r["email_contacto_actor"].strip().lower().replace(",", ".").replace(" ", "")
        em = e1 if EMAIL_RE.match(e1) else (e2 if EMAIL_RE.match(e2) else "")
        ap, am, nom = split_pg_nm(r["nombre_actual"])
        pg_p_clean.append(
            {
                "pg_uid": r["actor_uid"], "pg_cod": r["codigo_legado"], "pg_nombre": r["nombre_actual"],
                "pg_activo": r["activo"] == "True", "pg_dni_raw": rd, "pg_dni": dni_c,
                "pg_mobs": set(mobs), "pg_email": em, "pg_ap": ap, "pg_am": am, "pg_nom": nom,
                "pg_full": re.sub(r"\s+", " ", f"{ap} {am} {nom}".strip()), "pg_surnames": f"{ap} {am}".strip(),
            }
        )
    pg_p_df = pd.DataFrame(pg_p_clean)

    N_GA, N_PA = len(dim_actores), len(pg_p_df)
    tok_df_j = Counter(t for s in list(dim_actores["nombre_completo"]) + list(pg_p_df["pg_full"]) for t in set(tokenize_name(s)) if len(t) >= 2)
    NIDF = {t: float(np.log((N_GA + N_PA + 1.0) / (c + 1.0)) + 1.0) for t, c in tok_df_j.items()}
    MNIDF = max(NIDF.values()) if NIDF else 1.0

    def hung_idf_sim(s1: str, s2: str) -> float:
        t1 = [w for w in tokenize_name(s1) if len(w) >= 2 and w not in PARTICLES]
        t2 = [w for w in tokenize_name(s2) if len(w) >= 2 and w not in PARTICLES]
        if not t1 or not t2:
            return 0.0
        w1 = np.array([NIDF.get(w, MNIDF) for w in t1])
        w2 = np.array([NIDF.get(w, MNIDF) for w in t2])
        S = np.array([[ocr.sim(a, b) for b in t2] for a in t1])
        ri, ci = linear_sum_assignment(-(S * np.minimum(w1[:, None], w2[None, :])))
        ms, mw = S[ri, ci], np.minimum(w1[ri], w2[ci])
        sc_sym = float(np.sum(mw * ms) / (0.5 * (w1.sum() + w2.sum())))
        sc_min = float(np.sum(mw * ms) / min(w1.sum(), w2.sum()))
        if min(len(t1), len(t2)) >= 2 and int((ms >= 0.72).sum()) < 2:
            return 0.50 * sc_sym
        return 0.55 * sc_sym + 0.45 * sc_min

    def part_max_sim(s1: str, s2: str) -> float:
        t1 = [w for w in tokenize_name(s1) if len(w) >= 2 and w not in PARTICLES]
        t2 = [w for w in tokenize_name(s2) if len(w) >= 2 and w not in PARTICLES]
        if not t1 or not t2:
            return -1.0
        return float(max(ocr.sim(a, b) for a in t1 for b in t2))

    pg_dni_idx, pg_h1_idx = defaultdict(list), defaultdict(list)
    pg_mob_idx, pg_mh1_idx = defaultdict(list), defaultdict(list)
    pg_em_idx, pg_tok_idx = defaultdict(list), defaultdict(list)
    for j, r in pg_p_df.iterrows():
        d = r["pg_dni"]
        if len(d) == 8:
            pg_dni_idx[d].append(j)
            for k in range(8):
                pg_h1_idx[(k, d[:k] + "*" + d[k + 1 :])].append(j)
        for m in r["pg_mobs"]:
            pg_mob_idx[m].append(j)
            for k in range(9):
                pg_mh1_idx[(k, m[:k] + "*" + m[k + 1 :])].append(j)
        if r["pg_email"]:
            pg_em_idx[r["pg_email"]].append(j)
        toks = sorted(set(t for t in tokenize_name(r["pg_full"]) if len(t) >= 3 and t not in PARTICLES))
        for t in toks:
            if len(t) >= 4:
                pg_tok_idx[("T", t)].append(j)
            ph = spanish_phonetic(t)
            if len(ph) >= 3:
                pg_tok_idx[("P", ph)].append(j)
        for a in range(len(toks)):
            for b in range(a + 1, len(toks)):
                p1, p2 = spanish_phonetic(toks[a]), spanish_phonetic(toks[b])
                if p1 and p2:
                    pg_tok_idx[("B", p1, p2)].append(j)

    cross_cand_A: Set[Tuple[int, int]] = set()
    for i, r in dim_actores.iterrows():
        d = r["dni_final"]
        if len(d) == 8:
            for j in pg_dni_idx.get(d, []):
                cross_cand_A.add((i, j))
            for k in range(8):
                for j in pg_h1_idx.get((k, d[:k] + "*" + d[k + 1 :]), []):
                    cross_cand_A.add((i, j))
        mb = r["celular_final"]
        if len(mb) == 9:
            for j in pg_mob_idx.get(mb, []):
                cross_cand_A.add((i, j))
            for k in range(9):
                for j in pg_mh1_idx.get((k, mb[:k] + "*" + mb[k + 1 :]), []):
                    cross_cand_A.add((i, j))
        em = r["correo"]
        if em and em != "NA":
            for j in pg_em_idx.get(em, []):
                cross_cand_A.add((i, j))
        toks = sorted(set(t for t in tokenize_name(r["nombre_completo"]) if len(t) >= 3 and t not in PARTICLES))
        for t in toks:
            if len(t) >= 4 and len(pg_tok_idx.get(("T", t), [])) <= 35:
                for j in pg_tok_idx[("T", t)]:
                    cross_cand_A.add((i, j))
            ph = spanish_phonetic(t)
            if len(ph) >= 3 and len(pg_tok_idx.get(("P", ph), [])) <= 35:
                for j in pg_tok_idx[("P", ph)]:
                    cross_cand_A.add((i, j))
        for a in range(len(toks)):
            for b in range(a + 1, len(toks)):
                p1, p2 = spanish_phonetic(toks[a]), spanish_phonetic(toks[b])
                if p1 and p2 and len(pg_tok_idx.get(("B", p1, p2), [])) <= 25:
                    for j in pg_tok_idx[("B", p1, p2)]:
                        cross_cand_A.add((i, j))

    ga_dnis = dim_actores["dni_final"].values
    ga_fulls = dim_actores["nombre_completo"].values
    ga_surs = (dim_actores["apellido_paterno"].replace("NA", "") + " " + dim_actores["apellido_materno"].replace("NA", "")).str.strip().values
    ga_noms = dim_actores["nombres"].replace("NA", "").values
    ga_mobs = dim_actores["celular_final"].values
    ga_ems = dim_actores["correo"].values
    pa_dnis, pa_fulls, pa_surs = pg_p_df["pg_dni"].values, pg_p_df["pg_full"].values, pg_p_df["pg_surnames"].values
    pa_noms, pa_mobs, pa_ems = pg_p_df["pg_nom"].values, pg_p_df["pg_mobs"].values, pg_p_df["pg_email"].values

    cross_A_feats = []
    for i, j in sorted(cross_cand_A):
        d1, d2 = ga_dnis[i], pa_dnis[j]
        if d1 == "NA" or not d2:
            dl = -1
        elif d1 == d2:
            dl = 3
        elif len(d1) == 8 and len(d2) == 8:
            df_d = sum(a != b for a, b in zip(d1, d2))
            dl = 2 if df_d == 1 else (1 if df_d == 2 else 0)
        else:
            dl = 0
        ns = hung_idf_sim(ga_fulls[i], pa_fulls[j]) if (ga_fulls[i] != "NA" and pa_fulls[j]) else -1.0
        nl = -1 if ns < 0 else (3 if ns >= 0.85 else (2 if ns >= 0.68 else (1 if ns >= 0.50 else 0)))
        m1, m2s = ga_mobs[i], pa_mobs[j]
        pl = -1 if (m1 == "NA" or not m2s) else (2 if m1 in m2s else (1 if any(sum(a != b for a, b in zip(m1, m2)) == 1 for m2 in m2s) else 0))
        e1, e2 = ga_ems[i], pa_ems[j]
        el = -1 if (e1 == "NA" or not e2) else (2 if e1 == e2 else (1 if ocr.sim(e1.split("@")[0], e2.split("@")[0]) >= 0.82 else 0))
        cross_A_feats.append((i, j, dl, nl, pl, el, ns, part_max_sim(ga_noms[i], pa_noms[j]), part_max_sim(ga_surs[i], pa_surs[j])))

    def score_cross_actors(org_pair_bonus: Optional[Dict[Tuple[int, int], int]] = None):
        rows = [(i, j, dl, nl, pl, el, org_pair_bonus.get((i, j), -1) if org_pair_bonus else -1, ns, fn_s, sn_s) for i, j, dl, nl, pl, el, ns, fn_s, sn_s in cross_A_feats]
        gdf = pd.DataFrame(rows, columns=["i", "j", "dni_lvl", "nom_lvl", "cel_lvl", "mail_lvl", "org_lvl", "nom_sim", "fn_sim", "sn_sim"])
        active_c = [c for c in ["dni_lvl", "nom_lvl", "cel_lvl", "mail_lvl", "org_lvl"] if (gdf[c] != -1).sum() >= 10]
        p = np.where((gdf["dni_lvl"] == 3) & (gdf["nom_lvl"] >= 2), 0.95, np.where((gdf["dni_lvl"] == 2) & (gdf["nom_lvl"] >= 2), 0.80, np.where((gdf["dni_lvl"] == -1) & (gdf["nom_lvl"] == 3), 0.72, 0.02))).astype(float)
        doms = {c: sorted(v for v in gdf[c].unique() if v != -1) for c in active_c}
        pi = 0.03
        for _ in range(25):
            pi = float(np.clip(p.mean(), 0.002, 0.30))
            lo = np.full(len(gdf), np.log(pi / (1.0 - pi)))
            for c in active_c:
                vals = gdf[c].values
                obs = vals != -1
                K = len(doms[c])
                op, oq = p[obs].sum() + 0.5 * K, (1.0 - p[obs]).sum() + 0.5 * K
                iso = pava_increasing([np.log(((p[vals == v].sum() + 0.5) / op) / (((1.0 - p[vals == v]).sum() + 0.5) / oq)) for v in doms[c]])
                for v, lv in zip(doms[c], iso):
                    lo[vals == v] += lv
            p = 1.0 / (1.0 + np.exp(-np.clip(lo, -25.0, 25.0)))
        gdf["p_em"] = p

        valid_m, colls_d = defaultdict(list), defaultdict(list)
        for _, r in gdf.iterrows():
            i, j, prob = int(r["i"]), int(r["j"]), float(r["p_em"])
            if r["dni_lvl"] == 3 and r["nom_sim"] >= 0 and r["nom_sim"] < 0.45:
                colls_d[i].append((j, round(float(r["nom_sim"]), 3)))
                continue
            if r["nom_sim"] >= 0 and r["nom_sim"] < 0.48:
                continue
            if r["dni_lvl"] in (1, 2) and r["fn_sim"] >= 0 and r["fn_sim"] < 0.65 and r["cel_lvl"] < 2:
                continue
            if (r["cel_lvl"] >= 1 or r["mail_lvl"] >= 1) and r["sn_sim"] >= 0 and r["sn_sim"] < 0.55 and r["dni_lvl"] < 3:
                continue
            if r["dni_lvl"] == 0 and not (r["cel_lvl"] == 2 and r["nom_sim"] >= 0.84 and r["fn_sim"] >= 0.72):
                continue
            if r["dni_lvl"] == -1:
                if r["fn_sim"] >= 0 and r["fn_sim"] < 0.65:
                    continue
                if r["nom_sim"] < 0.84 and not (r["nom_sim"] >= 0.72 and (r["cel_lvl"] == 2 or r["mail_lvl"] == 2 or r["org_lvl"] == 1)):
                    continue
            if r["org_lvl"] == 1 and r["nom_sim"] >= 0.72:
                prob = max(prob, 0.88)
            if prob >= 0.50 or (r["dni_lvl"] == 3 and r["nom_sim"] >= 0.50):
                valid_m[i].append(
                    {
                        "j": j, "prob": prob, "dni_lvl": int(r["dni_lvl"]), "nom_sim": float(r["nom_sim"]),
                        "cel_lvl": int(r["cel_lvl"]), "mail_lvl": int(r["mail_lvl"]), "org_lvl": int(r["org_lvl"]),
                        "pg_activo": bool(pg_p_df.loc[j, "pg_activo"]),
                    }
                )
        for i in valid_m:
            valid_m[i].sort(key=lambda x: (x["pg_activo"], x["dni_lvl"] == 3, round(x["prob"], 3), x["nom_sim"]), reverse=True)
        return valid_m, colls_d, pi

    matches_A1, _, _ = score_cross_actors(None)

    # Pasada 2: Organizaciones Gold <-> Organizaciones PG
    g_o_exps = [expand_org_cross(r["nombre_canonico"]) for _, r in dim_ospas.iterrows()]
    p_o_exps = [expand_org_cross(r["org_razon_social"] or r["org_nombre"]) for _, r in df_pg_o.iterrows()]
    df_o_j = Counter(w for doc in (g_o_exps + p_o_exps) for w in set(doc.split()))
    IDFO = {w: float(np.log((len(g_o_exps) + len(p_o_exps) + 1.0) / (c + 1.0)) + 1.0) for w, c in df_o_j.items()}
    MIDFO = max(IDFO.values()) if IDFO else 1.0

    def acro_ent_sim(a: str, b: str) -> float:
        if a == b:
            return 1.0
        a_c, b_c = re.sub(r"[^A-Z]", "", a), re.sub(r"[^A-Z]", "", b)
        if not a_c or not b_c:
            return 0.0
        if a_c == b_c:
            return 0.96
        for pfx in GENERIC_ACRO_PFX:
            if a_c.startswith(pfx) and b_c.startswith(pfx):
                sa, sb = a_c[len(pfx) :], b_c[len(pfx) :]
                if not sa and not sb:
                    return 0.95
                if not sa or not sb:
                    return 0.50 if abs(len(a_c) - len(b_c)) <= 1 else 0.25
                return float(0.15 + 0.85 * (ocr.sim(sa, sb) ** 2))
        return ocr.sim(a_c, b_c)

    def acro_dp_strict(acro: str, full_str: str) -> float:
        a = re.sub(r"[^A-Z]", "", acro)
        words = [w for w in full_str.split() if len(w) >= 2 and not w.startswith(("CAP_", "LEY_"))]
        if len(a) < 4 or len(a) > 14 or len(words) < 2 or a in NON_ACRONYM_WORDS:
            return 0.0
        if a in words and is_true_acronym_tok(a):
            return 0.96
        a_vars = [a] + ([a.replace("DE", "", 1)] if ("DE" in a[2:-2] and "DE" not in words) else [])
        best = 0.0
        for av in a_vars:
            L, W = len(av), len(words)
            INF = 1e9
            dp = np.full((W + 1, L + 1), INF)
            dp[0, 0] = 0.0
            for wi in range(1, W + 1):
                word = words[wi - 1]
                idf_w = IDFO.get(word, MIDFO) / MIDFO
                skip_c = 0.05 if word in FUNC_WORDS else (0.25 if word in BOILER else (0.25 + 1.05 * idf_w))
                is_last = wi == W
                for pos in range(L + 1):
                    if dp[wi - 1, pos] >= INF:
                        continue
                    base = dp[wi - 1, pos]
                    if base + skip_c < dp[wi, pos]:
                        dp[wi, pos] = base + skip_c
                    for k in range(1, min(4, len(word), L - pos) + 1):
                        c = sum((2.0 if (is_last or idf_w > 0.72) else 1.0) for t in range(k) if av[pos + t] != word[t])
                        if av[pos] != word[0]:
                            c += 1.4
                        if base + c < dp[wi, pos + k]:
                            dp[wi, pos + k] = base + c
                for pos in range(L):
                    if dp[wi, pos] + 1.25 < dp[wi, pos + 1]:
                        dp[wi, pos + 1] = dp[wi, pos] + 1.25
            if dp[W, L] < INF / 2:
                best = max(best, max(0.0, 1.0 - dp[W, L] / (0.88 * L)))
        return float(best)

    g_aid_to_idx = {aid: i for i, aid in enumerate(dim_actores["actor_id"])}
    pg_uid_to_pidx = {uid: j for j, uid in enumerate(pg_p_df["pg_uid"])}
    gold_ospa_to_pg_pidxs: Dict[str, Set[int]] = defaultdict(set)
    for _, r in fact_asistencias[fact_asistencias["ospa_id_declarada"] != "NA"].iterrows():
        ai = g_aid_to_idx.get(r["actor_id"], -1)
        if ai in matches_A1:
            for m in matches_A1[ai]:
                if m["prob"] >= 0.70 or m["dni_lvl"] == 3:
                    gold_ospa_to_pg_pidxs[r["ospa_id_declarada"]].add(m["j"])

    pg_rep_to_oidxs: Dict[int, Set[int]] = defaultdict(set)
    pg_o_meta = []
    for j, r in df_pg_o.iterrows():
        en = p_o_exps[j]
        ic, uc, cc = geo_from_text_and_inei(f"{r['org_nombre']} {r['org_razon_social']} {r['org_direccion']} {r['org_abreviatura']}", r["org_region_id"])
        acros = detect_acros_strict(en, r["org_abreviatura"])
        toks = [w for w in en.split() if w not in FUNC_WORDS and len(w) >= 2]
        ruid = r["rep_actor_uid"].strip()
        rep_j = pg_uid_to_pidx.get(ruid, -1) if r["rep_naturaleza"] == "persona" else -1
        if rep_j >= 0:
            pg_rep_to_oidxs[rep_j].add(j)
        pg_o_meta.append(
            {
                "j": j, "uid": r["org_actor_uid"], "cod": r["org_codigo_legado"], "nom": r["org_nombre"],
                "rs": r["org_razon_social"], "abr": r["org_abreviatura"], "activo": r["org_activo"] == "True",
                "reg_inei": r["org_region_id"], "exp": en, "inei": ic, "ub": uc, "cal": cc,
                "acros": acros, "toks": toks, "topos": {t for t in toks if t in TOPONYMS},
                "legals": {t for t in toks if t in LEGAL_FORMS},
                "cores": {t for t in toks if t not in BOILER and t not in TOPONYMS and t not in acros},
                "pub_sub": {t for t in toks if t in PUBLIC_SUBUNITS}, "pub_ag": {t for t in toks if t in PUBLIC_AGENCIES},
                "rep_j": rep_j, "rep_nom": r["rep_nombre"],
            }
        )

    gold_o_meta = []
    for i, r in dim_ospas.iterrows():
        en = g_o_exps[i]
        ic, uc, cc = geo_from_text_and_inei(r["nombre_canonico"], "", r["ubigeo_reniec"])
        acros = detect_acros_strict(en, r["sigla"])
        toks = [w for w in en.split() if w not in FUNC_WORDS and len(w) >= 2]
        gold_o_meta.append(
            {
                "i": i, "oid": r["ospa_id"], "nom": r["nombre_canonico"], "sig": r["sigla"],
                "lvl": r["nivel_organizacional"], "exp": en, "inei": ic, "ub": uc, "cal": cc,
                "acros": acros, "toks": toks, "topos": {t for t in toks if t in TOPONYMS},
                "legals": {t for t in toks if t in LEGAL_FORMS},
                "cores": {t for t in toks if t not in BOILER and t not in TOPONYMS and t not in acros},
                "pub_sub": {t for t in toks if t in PUBLIC_SUBUNITS}, "pub_ag": {t for t in toks if t in PUBLIC_AGENCIES},
                "pg_pidxs": gold_ospa_to_pg_pidxs.get(r["ospa_id"], set()),
            }
        )

    vec_co = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=1)
    X_all_o = vec_co.fit_transform(g_o_exps + p_o_exps)
    S_cross_o = cosine_similarity(X_all_o[: len(dim_ospas)], X_all_o[len(dim_ospas) :])

    cross_cand_O: Set[Tuple[int, int]] = set()
    for i in range(len(dim_ospas)):
        for j in np.where(S_cross_o[i] >= 0.40)[0]:
            cross_cand_O.add((i, int(j)))
        for a in gold_o_meta[i]["acros"]:
            for j in range(len(df_pg_o)):
                if any(acro_ent_sim(a, b) >= 0.74 for b in pg_o_meta[j]["acros"]):
                    cross_cand_O.add((i, j))
        for pj in gold_o_meta[i]["pg_pidxs"]:
            for j in pg_rep_to_oidxs.get(pj, set()):
                cross_cand_O.add((i, j))

    def score_cross_org(ga: dict, pb: dict) -> Tuple[float, float, float, float, str]:
        t1, t2 = ga["toks"], pb["toks"]
        if not t1 or not t2:
            return 0.0, 0.0, 0.0, 0.0, "NONE"
        if (len(t1) == 1 and not ga["acros"] and len(t2) >= 3) or (len(t2) == 1 and not pb["acros"] and len(t1) >= 3):
            return 0.0, 0.0, 0.0, 0.0, "SINGLE_GENERIC_WORD"
        is_exact_exp = ga["exp"] == pb["exp"]
        if ga["lvl"] == "ENTIDAD_PUBLICA" or pb["pub_ag"]:
            if ga["pub_sub"] != pb["pub_sub"]:
                return 0.0, 0.0, 0.0, 0.0, "PUB_SUBUNIT_CONFLICT"
            if ga["pub_ag"] and pb["pub_ag"] and ga["pub_ag"] != pb["pub_ag"]:
                if not (ga["pub_ag"] == {"DIREPRO"} and pb["pub_ag"] == {"DIREPRO", "GORE"}) and not (pb["pub_ag"] == {"DIREPRO"} and ga["pub_ag"] == {"DIREPRO", "GORE"}):
                    return 0.0, 0.0, 0.0, 0.0, "PUB_AGENCY_CONFLICT"

        def tic(w: str) -> float:
            bw = IDFO.get(w, MIDFO)
            return (2.0 * MIDFO) if w.startswith(("CAP_", "LEY_")) else (0.30 * bw if w in BOILER else 1.40 * bw)

        w1, w2 = np.array([tic(w) for w in t1]), np.array([tic(w) for w in t2])
        S = np.zeros((len(t1), len(t2)))
        for ii, a in enumerate(t1):
            for jj, b in enumerate(t2):
                S[ii, jj] = acro_ent_sim(a, b) if (a in ga["acros"] and b in pb["acros"]) else ocr.sim(a, b)
        St = np.where(S >= 0.72, S, 0.0)
        ri, ci = linear_sum_assignment(-(St * np.minimum(w1[:, None], w2[None, :])))
        mw, ms = np.minimum(w1[ri], w2[ci]), St[ri, ci]
        s_sym = float(np.sum(mw * ms) / (0.5 * (w1.sum() + w2.sum())))
        if bool(ga["cores"] or ga["acros"]) and bool(pb["cores"] or pb["acros"]) and min(len(t1), len(t2)) >= 2:
            s_lex = 0.70 * s_sym + 0.30 * float(np.sum(mw * ms) / min(w1.sum(), w2.sum()))
        else:
            s_lex = s_sym

        s_acr, exact_acro = 0.0, False
        for x in ga["acros"]:
            for y in pb["acros"]:
                s = acro_ent_sim(x, y)
                if x == y and len(x) >= 4:
                    exact_acro = True
                if s >= 0.74:
                    s_acr = max(s_acr, s)
        for x in ga["acros"]:
            s_acr = max(s_acr, acro_dp_strict(x, pb["exp"]))
        for y in pb["acros"]:
            s_acr = max(s_acr, acro_dp_strict(y, ga["exp"]))

        rep_hit = pb["rep_j"] >= 0 and pb["rep_j"] in ga["pg_pidxs"]
        s_aa = float(1.0 / np.log2(2.0 + len(pg_rep_to_oidxs[pb["rep_j"]]))) if rep_hit else 0.0

        pen = 0.0
        if ga["inei"] and pb["inei"] and ga["inei"] != pb["inei"]:
            pen += 0.65
        elif ga["cal"] and pb["cal"] and ga["cal"] != pb["cal"]:
            if (not ga["ub"].endswith("00") and not pb["ub"].endswith("00")) or ("_" in ga["cal"] or "_" in pb["cal"]):
                pen += 0.45
        if ga["topos"] and pb["topos"] and not (ga["topos"] & pb["topos"]):
            if max(ocr.sim(x, y) for x in ga["topos"] for y in pb["topos"]) < 0.78:
                pen += 0.40
        if ga["acros"] and pb["acros"]:
            if max(acro_ent_sim(x, y) for x in ga["acros"] for y in pb["acros"]) < 0.74 and s_acr < 0.78:
                pen += 0.45
        if ga["cores"] and pb["cores"]:
            bc = max(ocr.sim(x, y) for x in ga["cores"] for y in pb["cores"])
            if bc < 0.68:
                pen += 0.40
            else:
                u1 = [x for x in ga["cores"] if max(ocr.sim(x, y) for y in pb["cores"]) < 0.72]
                u2 = [y for y in pb["cores"] if max(ocr.sim(y, x) for x in ga["cores"]) < 0.72]
                if u1 and u2 and s_acr < 0.80:
                    pen += 0.25
        if ga["legals"] and pb["legals"] and not (ga["legals"] & pb["legals"]) and s_acr < 0.80:
            if "COOPERATIVA" in (ga["legals"] | pb["legals"]):
                pen += 0.25

        base = 1.0 if (is_exact_exp or exact_acro) else max(s_lex, 0.96 * s_acr)
        score = max(0.0, min(1.0, float((min(1.0, base + 0.22 * s_aa) - pen) if (rep_hit and max(s_lex, s_acr) >= 0.40) else (base - pen))))
        if (is_exact_exp or exact_acro) and pen < 0.15:
            tag = "EXACTO_NOMBRE_O_SIGLA"
        elif rep_hit and score >= 0.65:
            tag = "GRAFO_REPRESENTANTE+LEX"
        elif s_acr >= max(s_lex, 0.74) and score >= 0.65:
            tag = "SIGLA_ENTROPIA_DP"
        else:
            tag = "HUNGARO_IC_OCR"
        return score, s_lex, s_acr, s_aa, tag

    matches_O: Dict[int, List[dict]] = defaultdict(list)
    for i, j in sorted(cross_cand_O):
        sc, sl, sa, saa, tag = score_cross_org(gold_o_meta[i], pg_o_meta[j])
        if sc >= 0.58:
            matches_O[i].append({"j": j, "score": sc, "s_lex": sl, "s_acr": sa, "s_aa": saa, "tag": tag, "pg_activo": pg_o_meta[j]["activo"]})
    for i in matches_O:
        matches_O[i].sort(key=lambda x: (x["pg_activo"], round(x["score"], 3), x["s_aa"] > 0), reverse=True)

    # Pasada 3: Realimentación colectiva Orgs -> Actores
    gold_oid_to_i = {r["ospa_id"]: i for i, r in dim_ospas.iterrows()}
    actor_to_gold_ois: Dict[int, Set[int]] = defaultdict(set)
    for _, r in fact_asistencias[fact_asistencias["ospa_id_declarada"] != "NA"].iterrows():
        ai, oi = g_aid_to_idx.get(r["actor_id"], -1), gold_oid_to_i.get(r["ospa_id_declarada"], -1)
        if ai >= 0 and oi >= 0:
            actor_to_gold_ois[ai].add(oi)
    org_pair_bonus: Dict[Tuple[int, int], int] = {}
    for ai, ois in actor_to_gold_ois.items():
        for oi in ois:
            for om in matches_O.get(oi, []):
                if om["score"] >= 0.72 and pg_o_meta[om["j"]]["rep_j"] >= 0:
                    org_pair_bonus[(ai, pg_o_meta[om["j"]]["rep_j"])] = 1
    matches_A_final, colls_A_final, _ = score_cross_actors(org_pair_bonus)

    # Adjuntar columnas de correlación PostgreSQL a dim_actores & dim_ospas
    act_pg_est, act_pg_uid, act_pg_json, syn_act_rows = [], [], [], []
    for i, r in dim_actores.iterrows():
        cands, colls = matches_A_final.get(i, []), colls_A_final.get(i, [])
        if cands:
            top = cands[0]
            pgr = pg_p_df.loc[top["j"]]
            alts = [pg_p_df.loc[c["j"], "pg_uid"] for c in cands[1:5]]
            est = "MATCH_EXACTO_DNI" if (top["dni_lvl"] == 3 and top["nom_sim"] >= 0.55) else (
                "MATCH_EXACTO_CONTACTO" if ((top["cel_lvl"] == 2 or top["mail_lvl"] == 2) and top["nom_sim"] >= 0.65) else (
                    "MATCH_ALTA_CONF_SINONIMO" if top["prob"] >= 0.85 else "POSIBLE_SINONIMO_REVISAR"
                )
            )
            enr = []
            if r["dni_final"] != "NA" and not pgr["pg_dni"]:
                enr.append(f"APORTA_DNI({r['dni_final']})")
            elif r["dni_final"] != "NA" and pgr["pg_dni"] and r["dni_final"] != pgr["pg_dni"]:
                enr.append(f"CORREGIR_DNI_PG({pgr['pg_dni']}->{r['dni_final']})")
            elif pgr["pg_dni_raw"] and len(pgr["pg_dni_raw"]) in (6, 7):
                enr.append(f"RESTAURAR_CEROS_DNI_PG({pgr['pg_dni_raw']}->{r['dni_final']})")
            if r["celular_final"] != "NA" and not pgr["pg_mobs"]:
                enr.append(f"APORTA_CELULAR(+51{r['celular_final']})")
            if r["correo"] != "NA" and not pgr["pg_email"]:
                enr.append(f"APORTA_CORREO({r['correo']})")
            if not pgr["pg_activo"]:
                enr.append("MATCH_EN_REGISTRO_PG_INACTIVO")
            if alts:
                enr.append(f"DUPLICADO_EN_PG({len(alts)+1}_registros)")
            evid = {
                "dni_match": {3: "EXACTO_8DIG", 2: "HAMMING_1", 1: "HAMMING_2", 0: "DIFERENTE", -1: "AUSENTE"}[top["dni_lvl"]],
                "nombre_sim_hungaro": round(top["nom_sim"], 3),
                "celular_match": {2: "EXACTO", 1: "HAMMING_1", 0: "DIFERENTE", -1: "AUSENTE"}[top["cel_lvl"]],
                "correo_match": {2: "EXACTO", 1: "SIMILAR", 0: "DIFERENTE", -1: "AUSENTE"}[top["mail_lvl"]],
                "org_compartida_cross_db": bool(top["org_lvl"] == 1),
            }
            act_pg_est.append(est)
            act_pg_uid.append(pgr["pg_uid"])
            act_pg_json.append(json.dumps({"estado": est, "score_correlacion": round(float(top["prob"]), 4), "pg_actor_uid": pgr["pg_uid"], "pg_codigo_legado": pgr["pg_cod"] or None, "pg_nombre_actual": pgr["pg_nombre"], "pg_activo": bool(pgr["pg_activo"]), "pg_uids_alternativos": alts, "evidencia": evid, "enriquecimiento_sugerido_a_pg": enr}, ensure_ascii=False))
            syn_act_rows.append({"actor_id_gold": r["actor_id"], "dni_gold": r["dni_final"], "nombre_gold": r["nombre_completo"], "estado_correlacion": est, "score_em": round(float(top["prob"]), 4), "pg_actor_uid": pgr["pg_uid"], "pg_codigo_legado": pgr["pg_cod"] or "NA", "pg_nombre_actual": pgr["pg_nombre"], "pg_dni": pgr["pg_dni"] or "NA", "pg_activo": pgr["pg_activo"], "nombre_sim_hungaro": round(top["nom_sim"], 3), "dni_match": evid["dni_match"], "celular_match": evid["celular_match"], "enriquecimiento_a_pg": "; ".join(enr) or "OK_SINCRONIZADO"})
        elif colls:
            cj, csim = colls[0]
            pgr = pg_p_df.loc[cj]
            est = "COLISION_DNI_CON_PG_REVISAR"
            act_pg_est.append(est); act_pg_uid.append("NA")
            act_pg_json.append(json.dumps({"estado": est, "score_correlacion": 0.0, "pg_actor_uid_colision": pgr["pg_uid"], "pg_nombre_colision": pgr["pg_nombre"], "pg_activo": bool(pgr["pg_activo"]), "nombre_sim_hungaro": csim, "nota": "Mismo DNI 8-dig en PG pero nombres incompatibles."}, ensure_ascii=False))
            syn_act_rows.append({"actor_id_gold": r["actor_id"], "dni_gold": r["dni_final"], "nombre_gold": r["nombre_completo"], "estado_correlacion": est, "score_em": 0.0, "pg_actor_uid": pgr["pg_uid"], "pg_codigo_legado": pgr["pg_cod"] or "NA", "pg_nombre_actual": pgr["pg_nombre"], "pg_dni": pgr["pg_dni"] or "NA", "pg_activo": pgr["pg_activo"], "nombre_sim_hungaro": csim, "dni_match": "COLISION_DNI", "celular_match": "NA", "enriquecimiento_a_pg": "REVISAR_COLISION_DNI_PLANTILLA"})
        else:
            est = "SIN_MATCH_NUEVO_PARA_PG"
            act_pg_est.append(est); act_pg_uid.append("NA")
            act_pg_json.append(json.dumps({"estado": est, "score_correlacion": 0.0, "pg_actor_uid": None, "nota": "Actor no encontrado en dump PostgreSQL (candidato a INSERT)."}, ensure_ascii=False))

    dim_actores["pg_correlacion_estado"] = act_pg_est
    dim_actores["pg_actor_uid"] = act_pg_uid
    dim_actores["correlacion_postgresql"] = act_pg_json

    osp_pg_est, osp_pg_uid, osp_pg_json, syn_osp_rows = [], [], [], []
    for i, r in dim_ospas.iterrows():
        cands = matches_O.get(i, [])
        if cands:
            top = cands[0]
            pgo = pg_o_meta[top["j"]]
            alts = [pg_o_meta[c["j"]]["uid"] for c in cands[1:5]]
            est = "MATCH_EXACTO_NOMBRE_SIGLA" if top["tag"] == "EXACTO_NOMBRE_O_SIGLA" else (
                "MATCH_GRAFO_REPRESENTANTE" if top["tag"] == "GRAFO_REPRESENTANTE+LEX" else (
                    "MATCH_ALTA_CONF_SINONIMO" if top["score"] >= 0.72 else "POSIBLE_SINONIMO_REVISAR"
                )
            )
            enr = []
            if r["sigla"] != "NA" and not pgo["abr"]:
                enr.append(f"APORTA_SIGLA({r['sigla']})")
            if r["ubigeo_reniec"] != "NA" and not pgo["reg_inei"]:
                in_inf = RENIEC_TO_INEI.get(r["ubigeo_reniec"][:2], "")
                if in_inf:
                    enr.append(f"APORTA_REGION_INEI({in_inf})/UBIGEO({r['ubigeo_reniec']})")
            if not pgo["activo"]:
                enr.append("MATCH_EN_ORG_PG_INACTIVA")
            if alts:
                enr.append(f"DUPLICADO_EN_PG({len(alts)+1}_orgs)")
            evid = {"metodo": top["tag"], "sim_lexica_hungaro_ic": round(top["s_lex"], 3), "sim_sigla_entropia_dp": round(top["s_acr"], 3), "puente_representante_aa": round(top["s_aa"], 3), "pg_rep_nombre": pgo["rep_nom"] or None}
            osp_pg_est.append(est); osp_pg_uid.append(pgo["uid"])
            osp_pg_json.append(json.dumps({"estado": est, "score_correlacion": round(float(top["score"]), 3), "pg_org_actor_uid": pgo["uid"], "pg_org_codigo_legado": pgo["cod"] or None, "pg_org_nombre": pgo["nom"], "pg_org_activo": bool(pgo["activo"]), "pg_org_uids_alternativos": alts, "evidencia": evid, "enriquecimiento_sugerido_a_pg": enr}, ensure_ascii=False))
            syn_osp_rows.append({"ospa_id_gold": r["ospa_id"], "nombre_gold": r["nombre_canonico"], "sigla_gold": r["sigla"], "ubigeo_gold": r["ubigeo_reniec"], "eventos_ospa_total": r["eventos_ospa_total"], "estado_correlacion": est, "score_correlacion": round(float(top["score"]), 3), "metodo": top["tag"], "pg_org_actor_uid": pgo["uid"], "pg_codigo_legado": pgo["cod"] or "NA", "pg_org_nombre": pgo["nom"], "pg_abreviatura": pgo["abr"] or "NA", "pg_region_inei": pgo["reg_inei"] or "NA", "pg_activo": pgo["activo"], "pg_rep_nombre": pgo["rep_nom"] or "NA", "enriquecimiento_a_pg": "; ".join(enr) or "OK_SINCRONIZADO"})
        else:
            est = "SIN_MATCH_NUEVO_PARA_PG"
            osp_pg_est.append(est); osp_pg_uid.append("NA")
            osp_pg_json.append(json.dumps({"estado": est, "score_correlacion": 0.0, "pg_org_actor_uid": None, "nota": "Organización no encontrada en dump PostgreSQL (candidata a INSERT)."}, ensure_ascii=False))

    dim_ospas["pg_correlacion_estado"] = osp_pg_est
    dim_ospas["pg_org_actor_uid"] = osp_pg_uid
    dim_ospas["correlacion_postgresql"] = osp_pg_json

    syn_act_df = pd.DataFrame(syn_act_rows).sort_values(["estado_correlacion", "score_em"], ascending=[True, False]).reset_index(drop=True)
    syn_osp_df = pd.DataFrame(syn_osp_rows).sort_values(["estado_correlacion", "score_correlacion", "eventos_ospa_total"], ascending=[True, False, False]).reset_index(drop=True)

    # ------------------------------------------------------------------
    # 7. PESTAÑAS DE PERSISTENCIA CERO PÉRDIDA (EXCLUSIONES, ANULADOS, PG, BRONZE)
    # ------------------------------------------------------------------
    represented_oids = set(x.strip() for s in dim_ospas["ospa_ids_origen"] for x in s.split("|") if x.strip())
    df_raw_o_norm = df_raw["organizacion_ospa"].apply(norm_ascii)
    ospa_norm_to_rids = df_raw[df_raw_o_norm != ""].groupby(df_raw_o_norm[df_raw_o_norm != ""])["row_id"].apply(list).to_dict()

    excl_ospa_rows = []
    for _, r in df_osp_res.iterrows():
        oid = r["ospa_id_propuesto"]
        if oid in represented_oids:
            continue
        d = parse_dec(r["decision_humana"])
        cr = (d.get("columnas_resueltas") or {}) if d else {}
        lvl_post = clean_ws(cr.get("nivel_propuesto", "")) or clean_ws(r["nivel_propuesto"])
        nom_post = clean_ws(cr.get("nombre_canonico_propuesto", "")) or clean_ws(r["nombre_canonico_propuesto"])
        sig_post = clean_ws(cr.get("sigla_propuesta", "")) or clean_ws(r["sigla_propuesta"])
        rids_o = sorted(set(rid for part in r["variantes_unificadas"].split("||") for rid in ospa_norm_to_rids.get(norm_ascii(re.sub(r"\s*\(\d+x\)$", "", part.strip()).strip()), [])))
        excl_ospa_rows.append(
            {
                "ospa_id_origen": oid,
                "motivo_exclusion_dim_ospas": f"CLASIFICADO_{lvl_post}" if lvl_post.startswith("NO_ES_OSPA") else "OSPA_REAL_FILAS_EN_CUARENTENA",
                "nivel_post_vlm": lvl_post, "sigla_post_vlm": sig_post or "NA", "nombre_post_vlm": nom_post,
                "ubigeo_reniec_inferido": r["ubigeo_reniec_inferido"] or "NA",
                "n_variantes": int(r["n_variantes"]), "n_filas": int(r["n_filas"]),
                "id_evento_pagina": r["id_evento_pagina"], "row_ids": " | ".join(rids_o),
                "dnis_respaldo": r["dnis_respaldo"], "variantes_unificadas_completas": r["variantes_unificadas"],
                "vlm_recomendacion": (d.get("recomendacion", "aprobado_directo") if d else "aprobado_directo"),
                "vlm_motivo": (d.get("motivo_recomendacion", "") if d else "") or "Clasificación automática confirmada",
            }
        )
    excl_ospas_df = pd.DataFrame(excl_ospa_rows).sort_values(["motivo_exclusion_dim_ospas", "n_filas"], ascending=[True, False]).reset_index(drop=True)

    # Log celda a celda de valores anulados a NA
    act_rids_map = fact_asistencias.groupby("actor_id")["row_id"].apply(list).to_dict()
    audit_rows = []
    checks = [
        ("dni_final", "dni_final", "DNI atípico (≠8 dígitos), dummy o marcado no_resuelto por VLM"),
        ("celular_final", "celular_final", "Teléfono truncado (≠9 dígitos), no móvil o dummy (ej. 987654321)"),
        ("correo", "correo", "Correo con sintaxis inválida o teléfono/texto filtrado en columna correo"),
        ("cargo", "cargo", "Ruido OCR, puntuación, dígitos o nombre de OSPA filtrado en columna cargo"),
        ("institucion", "institucion", "Topónimo puro (evacuado a UBIGEO), celular o ruido en columna institucion"),
        ("ubigeo_reniec", "ubicacion", "Texto en ubicacion numérico/ruido no mapeable a UBIGEO RENIEC"),
    ]
    for _, ar in dim_actores.iterrows():
        aid = ar["actor_id"]
        rids = act_rids_map.get(aid, [])
        for gold_col, raw_col, base_reason in checks:
            if ar[gold_col] == "NA":
                raw_vals, raw_rids_hit = [], []
                for x in rids:
                    v = raw_by_rid[x][raw_col].strip()
                    if v and v.lower() not in NULL_LITERALS:
                        raw_vals.append(v); raw_rids_hit.append(x)
                if raw_vals:
                    audit_rows.append({"tabla_gold": "dim_actores", "entidad_id": aid, "row_ids_origen": " | ".join(raw_rids_hit), "campo_gold": gold_col, "campo_origen": raw_col, "valor_original_completo": " || ".join(dict.fromkeys(raw_vals)), "valor_gold": "NA", "motivo_descarte": base_reason})
    for _, fr in fact_asistencias.iterrows():
        raw_nf = raw_by_rid[fr["row_id"]]["numero_fila"].strip()
        if fr["numero_fila"] == "NA" and raw_nf:
            audit_rows.append({"tabla_gold": "fact_asistencias", "entidad_id": fr["actor_id"], "row_ids_origen": fr["row_id"], "campo_gold": "numero_fila", "campo_origen": "numero_fila", "valor_original_completo": raw_nf, "valor_gold": "NA", "motivo_descarte": "Artefacto OCR tipo path-traversal (../) purgado por higiene"})
    for _, er in dim_eventos.iterrows():
        for gc, oc, rsn in (
            ("fecha_evento", "fechas_detectadas_origen", "Fecha ausente en hoja física o año corrupto no recuperable según VLM"),
            ("lugar_evento", "lugares_detectados_origen", "Lugar ausente en cabecera física o alucinación OCR según VLM"),
            ("tema_evento", "temas_detectados_origen", "Tema ausente en cabecera física o texto de membrete descartado según VLM"),
        ):
            orig_v = er[oc].strip()
            if er[gc] == "NA" and orig_v and orig_v != "NA":
                audit_rows.append({"tabla_gold": "dim_eventos", "entidad_id": er["evento_canonico_id"], "row_ids_origen": er["id_evento_pagina"], "campo_gold": gc, "campo_origen": oc, "valor_original_completo": orig_v, "valor_gold": "NA", "motivo_descarte": rsn})
    audit_discarded_df = pd.DataFrame(audit_rows).sort_values(["tabla_gold", "campo_gold", "entidad_id"]).reset_index(drop=True)

    # Registros exclusivos de PostgreSQL (sin match primario ni alternativo)
    matched_pg_a_all: Set[str] = set()
    for s in dim_actores["correlacion_postgresql"]:
        obj = json.loads(s)
        if obj.get("pg_actor_uid"):
            matched_pg_a_all.add(obj["pg_actor_uid"])
        if obj.get("pg_actor_uid_colision"):
            matched_pg_a_all.add(obj["pg_actor_uid_colision"])
        matched_pg_a_all.update(obj.get("pg_uids_alternativos", []))
    matched_pg_o_all: Set[str] = set()
    for s in dim_ospas["correlacion_postgresql"]:
        obj = json.loads(s)
        if obj.get("pg_org_actor_uid"):
            matched_pg_o_all.add(obj["pg_org_actor_uid"])
        matched_pg_o_all.update(obj.get("pg_org_uids_alternativos", []))

    pg_act_unmatched = df_pg_a[(df_pg_a["naturaleza"] == "persona") & (~df_pg_a["actor_uid"].isin(matched_pg_a_all))].copy().reset_index(drop=True)
    pg_act_unmatched.insert(0, "estado_cruce_pdf24", "SOLO_EN_POSTGRESQL_SIN_MATCH")
    pg_org_unmatched = df_pg_o[~df_pg_o["org_actor_uid"].isin(matched_pg_o_all)].copy().reset_index(drop=True)
    pg_org_unmatched.insert(0, "estado_cruce_pdf24", "SOLO_EN_POSTGRESQL_SIN_MATCH")

    # Capa Bronze íntegra enlazada a Gold
    fact_map = fact_asistencias.set_index("row_id")[["actor_id", "evento_canonico_id", "ospa_id_declarada"]].to_dict("index")
    quar_map = quarantine_df.set_index("row_id")[["evento_canonico_id"]].to_dict("index")
    raw_bronze = df_raw.copy()
    dest_c, aid_c, ev_c_l, oid_c = [], [], [], []
    for rid in raw_bronze["row_id"]:
        if rid in fact_map:
            dest_c.append("FACT_GOLD"); aid_c.append(fact_map[rid]["actor_id"]); ev_c_l.append(fact_map[rid]["evento_canonico_id"]); oid_c.append(fact_map[rid]["ospa_id_declarada"])
        else:
            dest_c.append("QUARANTINE"); aid_c.append("NA"); ev_c_l.append(quar_map[rid]["evento_canonico_id"]); oid_c.append("NA")
    raw_bronze.insert(0, "destino_gold", dest_c)
    raw_bronze.insert(1, "actor_id_gold", aid_c)
    raw_bronze.insert(2, "evento_canonico_id_gold", ev_c_l)
    raw_bronze.insert(3, "ospa_id_gold", oid_c)

    # ------------------------------------------------------------------
    # 8. DATA FIREWALLS + EXPORTACIÓN CSVs Y EXCEL PROFESIONAL 13 PESTAÑAS
    # ------------------------------------------------------------------
    assert dim_actores["actor_id"].is_unique
    assert dim_ospas["ospa_id"].is_unique
    assert dim_eventos["evento_canonico_id"].is_unique
    assert fact_asistencias["row_id"].is_unique
    assert len(fact_asistencias) + len(quarantine_df) == len(df_raw)
    assert dim_actores.loc[dim_actores["dni_final"] != "NA", "dni_final"].str.match(r"^\d{8}$").all()
    assert dim_actores.loc[dim_actores["celular_final"] != "NA", "celular_final"].str.match(r"^9\d{8}$").all()
    assert dim_actores.loc[dim_actores["ubigeo_reniec"] != "NA", "ubigeo_reniec"].str.match(r"^\d{6}$").all()
    assert dim_ospas.loc[dim_ospas["ubigeo_reniec"] != "NA", "ubigeo_reniec"].str.match(r"^\d{6}$").all()
    for col in ("reuniones", "participatividad", "correlacion_postgresql"):
        for x in dim_actores[col]:
            json.loads(x)
    for x in dim_ospas["correlacion_postgresql"]:
        json.loads(x)

    dim_actores.to_csv(out_dir / "dim_actores.csv", index=False, encoding="utf-8-sig")
    dim_ospas.to_csv(out_dir / "dim_ospas.csv", index=False, encoding="utf-8-sig")
    dim_eventos.to_csv(out_dir / "dim_eventos.csv", index=False, encoding="utf-8-sig")
    fact_asistencias.to_csv(out_dir / "fact_asistencias.csv", index=False, encoding="utf-8-sig")
    quarantine_df.to_csv(out_dir / "quarantine_registros.csv", index=False, encoding="utf-8-sig")

    # Construcción de libro Excel con estilos, fórmulas dinámicas y gráfico
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    NAVY_HDR = PatternFill("solid", fgColor="1B365D")
    SLATE_HDR = PatternFill("solid", fgColor="34495E")
    AMBER_HDR = PatternFill("solid", fgColor="7A5230")
    BRONZE_HDR = PatternFill("solid", fgColor="4A5568")
    ZEBRA_FILL = PatternFill("solid", fgColor="F4F6F9")
    OK_FILL = PatternFill("solid", fgColor="E6F4EA")
    WARN_FILL = PatternFill("solid", fgColor="FEF7E0")
    ALERT_FILL = PatternFill("solid", fgColor="FCE8E6")
    FONT_HDR = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
    FONT_TITLE = Font(name="Calibri", size=14, bold=True, color="1B365D")
    FONT_SUB = Font(name="Calibri", size=10, italic=True, color="4A5568")
    FONT_SEC = Font(name="Calibri", size=10, bold=True, color="1B365D")
    FONT_DATA = Font(name="Calibri", size=10, color="1F2937")
    FONT_BOLD = Font(name="Calibri", size=10, bold=True, color="1F2937")
    THIN = Side(style="thin", color="D1D5DB")
    BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

    ws_res = wb.create_sheet("Resumen_Integracion")
    ws_res.sheet_properties.tabColor = "1B365D"
    ws_res["A1"] = "AVISA · BASE INTEGRADA GOLD + TRAZABILIDAD CERO PÉRDIDA (v2)"
    ws_res["A1"].font = FONT_TITLE
    ws_res["A2"] = f"Conservación integral: salida_pdf24.csv ({len(df_raw):,} filas) + PostgreSQL ({(df_pg_a['naturaleza']=='persona').sum():,} personas / {len(df_pg_o):,} orgs)"
    ws_res["A2"].font = FONT_SUB

    for ci, h in enumerate(["Bloque / Auditoría", "Indicador", "Cantidad (Fórmula)", "Porcentaje / Control", "Pestaña donde persiste"], start=1):
        c = ws_res.cell(row=4, column=ci, value=h)
        c.fill = NAVY_HDR; c.font = FONT_HDR; c.border = BORDER
        c.alignment = Alignment(horizontal="center" if ci in (3, 4) else "left", vertical="center")
    ws_res.row_dimensions[4].height = 24

    act_dni_c = get_column_letter(list(dim_actores.columns).index("dni_final") + 1)
    act_ub_c = get_column_letter(list(dim_actores.columns).index("ubigeo_reniec") + 1)
    act_ap_c = get_column_letter(list(dim_actores.columns).index("alta_participacion") + 1)
    act_pge_c = get_column_letter(list(dim_actores.columns).index("pg_correlacion_estado") + 1)
    act_pgu_c = get_column_letter(list(dim_actores.columns).index("pg_actor_uid") + 1)
    osp_ub_c = get_column_letter(list(dim_ospas.columns).index("ubigeo_reniec") + 1)
    osp_pge_c = get_column_letter(list(dim_ospas.columns).index("pg_correlacion_estado") + 1)
    osp_pgu_c = get_column_letter(list(dim_ospas.columns).index("pg_org_actor_uid") + 1)
    ev_fec_c = get_column_letter(list(dim_eventos.columns).index("fecha_evento") + 1)

    n_raw, n_fact, n_quar = len(raw_bronze) + 1, len(fact_asistencias) + 1, len(quarantine_df) + 1
    n_act, n_osp, n_ev = len(dim_actores) + 1, len(dim_ospas) + 1, len(dim_eventos) + 1
    n_excl_o, n_aud, n_pga_u, n_pgo_u = len(excl_ospas_df) + 1, len(audit_discarded_df) + 1, len(pg_act_unmatched) + 1, len(pg_org_unmatched) + 1

    res_spec = [
        ("1. Conservación PDF24", "Total filas origen (salida_pdf24.csv — Capa Bronze íntegra)", f"=COUNTA(Raw_salida_pdf24_Bronze!E2:E{n_raw})", "=1", "Raw_salida_pdf24_Bronze"),
        ("1. Conservación PDF24", "Asistencias válidas en Capa Gold (fact_asistencias)", f"=COUNTA(fact_asistencias!A2:A{n_fact})", "=C6/C5", "fact_asistencias"),
        ("1. Conservación PDF24", "Filas aisladas en Cuarentena (texto_crudo completo + cols raw)", f"=COUNTA(quarantine_registros!A2:A{n_quar})", "=C7/C5", "quarantine_registros"),
        ("1. Conservación PDF24", "Control de Conservación (Fact + Cuarentena - Origen = 0)", "=C6+C7-C5", '=IF(C8=0,"OK_CERO_PERDIDA","REVISAR")', "Verificación automática"),
        ("2. Capa Gold Curada", "Eventos canónicos (dim_eventos)", f"=COUNTA(dim_eventos!A2:A{n_ev})", f'=COUNTIF(dim_eventos!{ev_fec_c}2:{ev_fec_c}{n_ev},"<>NA")/C9', "dim_eventos"),
        ("2. Capa Gold Curada", "Actores únicos consolidados (dim_actores)", f"=COUNTA(dim_actores!A2:A{n_act})", f'=COUNTIF(dim_actores!{act_dni_c}2:{act_dni_c}{n_act},"<>NA")/C10', "dim_actores"),
        ("2. Capa Gold Curada", "Actores con UBIGEO RENIEC de 6 dígitos", f'=COUNTIF(dim_actores!{act_ub_c}2:{act_ub_c}{n_act},"<>NA")', "=C11/C10", "dim_actores"),
        ("2. Capa Gold Curada", "Actores con alta_participacion = TRUE (Otsu 1D adaptativo)", f"=COUNTIF(dim_actores!{act_ap_c}2:{act_ap_c}{n_act},TRUE)", "=C12/C10", "dim_actores"),
        ("2. Capa Gold Curada", "Organizaciones / OSPAs únicas (dim_ospas, variantes completas)", f"=COUNTA(dim_ospas!A2:A{n_osp})", f'=COUNTIF(dim_ospas!{osp_ub_c}2:{osp_ub_c}{n_osp},"<>NA")/C13', "dim_ospas"),
        ("3. Auditoría Cero Pérdida", "OSPAs excluidas de dim_ospas (NO_ES_OSPA_* + cuarentena)", f"=COUNTA(OSPAs_Excluidas_y_No_OSPA!A2:A{n_excl_o})", "Sin pérdida", "OSPAs_Excluidas_y_No_OSPA"),
        ("3. Auditoría Cero Pérdida", "Valores individuales descartados/anulados a NA registrados", f"=COUNTA(Auditoria_Valores_Anulados!A2:A{n_aud})", "Log celda a celda", "Auditoria_Valores_Anulados"),
        ("4. Integración PostgreSQL", "Actores Gold correlacionados con PostgreSQL (match válido)", f'=COUNTIF(dim_actores!{act_pgu_c}2:{act_pgu_c}{n_act},"<>NA")', "=C16/C10", "dim_actores / Sinonimias_Actores_PG"),
        ("4. Integración PostgreSQL", "Actores Gold con colisión de DNI frente a PG (aislados)", f'=COUNTIF(dim_actores!{act_pge_c}2:{act_pge_c}{n_act},"COLISION_DNI_CON_PG_REVISAR")', "=C17/C10", "Sinonimias_Actores_PG"),
        ("4. Integración PostgreSQL", "Actores Gold nuevos para INSERT en PostgreSQL", f'=COUNTIF(dim_actores!{act_pge_c}2:{act_pge_c}{n_act},"SIN_MATCH_NUEVO_PARA_PG")', "=C18/C10", "dim_actores"),
        ("4. Integración PostgreSQL", "Personas exclusivas de PostgreSQL (sin match en PDF24)", f"=COUNTA(PG_Actores_Sin_Match!A2:A{n_pga_u})", "22 cols PG intactas", "PG_Actores_Sin_Match"),
        ("4. Integración PostgreSQL", "OSPAs Gold correlacionadas con PostgreSQL (match válido)", f'=COUNTIF(dim_ospas!{osp_pgu_c}2:{osp_pgu_c}{n_osp},"<>NA")', "=C20/C13", "dim_ospas / Sinonimias_Orgs_PG"),
        ("4. Integración PostgreSQL", "OSPAs Gold nuevas para INSERT en PostgreSQL", f'=COUNTIF(dim_ospas!{osp_pge_c}2:{osp_pge_c}{n_osp},"SIN_MATCH_NUEVO_PARA_PG")', "=C21/C13", "dim_ospas"),
        ("4. Integración PostgreSQL", "Organizaciones exclusivas de PostgreSQL (sin match en PDF24)", f"=COUNTA(PG_Orgs_Sin_Match!A2:A{n_pgo_u})", "48 cols PG intactas", "PG_Orgs_Sin_Match"),
    ]
    for r_off, (blk, ind, fc, fp, tab) in enumerate(res_spec, start=5):
        vals = [blk, ind, fc, fp, tab]
        for ci, v in enumerate(vals, start=1):
            c = ws_res.cell(row=r_off, column=ci, value=v)
            c.font = FONT_BOLD if r_off == 8 else FONT_DATA
            c.border = BORDER
            if r_off == 8:
                c.fill = OK_FILL
            elif r_off % 2 == 0:
                c.fill = ZEBRA_FILL
            c.alignment = Alignment(horizontal="right" if ci == 3 else ("center" if ci == 4 else "left"), vertical="center")
        ws_res.cell(row=r_off, column=3).number_format = "#,##0"
        if isinstance(fp, str) and fp.startswith("=") and "IF(" not in fp:
            ws_res.cell(row=r_off, column=4).number_format = "0.0%"
        ws_res.row_dimensions[r_off].height = 20

    ws_res["A24"] = "Distribución de Correlación Gold ↔ PostgreSQL"
    ws_res["A24"].font = FONT_SEC
    for ci, h in enumerate(["Entidad", "Enlazado con PG", "Nuevo para INSERT en PG", "Exclusivo PG (sin match PDF24)"], start=1):
        c = ws_res.cell(row=25, column=ci, value=h)
        c.fill = SLATE_HDR; c.font = FONT_HDR; c.border = BORDER
    ws_res.cell(row=26, column=1, value="Actores (Personas)").font = FONT_BOLD
    ws_res.cell(row=26, column=2, value="=C16").number_format = "#,##0"
    ws_res.cell(row=26, column=3, value="=C18").number_format = "#,##0"
    ws_res.cell(row=26, column=4, value="=C19").number_format = "#,##0"
    ws_res.cell(row=27, column=1, value="Organizaciones / OSPAs").font = FONT_BOLD
    ws_res.cell(row=27, column=2, value="=C20").number_format = "#,##0"
    ws_res.cell(row=27, column=3, value="=C21").number_format = "#,##0"
    ws_res.cell(row=27, column=4, value="=C22").number_format = "#,##0"
    for rr in (26, 27):
        for cc in range(1, 5):
            ws_res.cell(row=rr, column=cc).border = BORDER

    chart = BarChart()
    chart.type = "col"
    chart.style = 10
    chart.title = "Cobertura de Integración: Capa Gold PDF24 vs PostgreSQL"
    chart.y_axis.title = "Entidades"
    chart.x_axis.title = "Dimensión"
    chart.add_data(Reference(ws_res, min_col=2, min_row=25, max_col=4, max_row=27), titles_from_data=True)
    chart.set_categories(Reference(ws_res, min_col=1, min_row=26, max_row=27))
    chart.width = 18
    chart.height = 9.5
    ws_res.add_chart(chart, "G4")
    ws_res.freeze_panes = "A5"
    for ci, w in ((1, 25), (2, 56), (3, 18), (4, 24), (5, 34)):
        ws_res.column_dimensions[get_column_letter(ci)].width = w

    def write_sheet(name: str, df_in: pd.DataFrame, hdr_fill: PatternFill, tab_color: str, status_col: Optional[str] = None) -> None:
        ws = wb.create_sheet(name)
        ws.sheet_properties.tabColor = tab_color
        cols = list(df_in.columns)
        ws.append(cols)
        for ci in range(1, len(cols) + 1):
            c = ws.cell(row=1, column=ci)
            c.fill = hdr_fill; c.font = FONT_HDR; c.border = BORDER
            c.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        ws.row_dimensions[1].height = 24
        for r_vals in df_in.itertuples(index=False, name=None):
            ws.append([xl_safe(v) for v in r_vals])
        max_r, max_c = len(df_in) + 1, len(cols)
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = f"A1:{get_column_letter(max_c)}{max_r}"
        full_grid = (len(df_in) * max_c) <= 50000
        for ri in range(2, max_r + 1):
            is_even = ri % 2 == 0
            for ci in range(1, max_c + 1):
                cell = ws.cell(row=ri, column=ci)
                cell.font = FONT_DATA
                if full_grid:
                    cell.border = BORDER
                    if is_even:
                        cell.fill = ZEBRA_FILL
        if status_col and status_col in cols and max_r >= 2:
            sc_let = get_column_letter(cols.index(status_col) + 1)
            rng_s = f"{sc_let}2:{sc_let}{max_r}"
            for tok, fl in (
                ('"MATCH_EXACTO_DNI"', OK_FILL), ('"MATCH_EXACTO_NOMBRE_SIGLA"', OK_FILL),
                ('"MATCH_GRAFO_REPRESENTANTE"', OK_FILL), ('"FACT_GOLD"', OK_FILL),
                ('"POSIBLE_SINONIMO_REVISAR"', WARN_FILL),
                ('"COLISION_DNI_CON_PG_REVISAR"', ALERT_FILL), ('"QUARANTINE"', ALERT_FILL),
            ):
                ws.conditional_formatting.add(rng_s, CellIsRule(operator="equal", formula=[tok], fill=fl))
        sample_df = df_in.head(120)
        for ci, col_name in enumerate(cols, start=1):
            mx = max([len(str(col_name))] + [len(str(v)[:60]) for v in sample_df[col_name]])
            ws.column_dimensions[get_column_letter(ci)].width = min(max(mx + 3, 12), 46)

    write_sheet("dim_actores", dim_actores, NAVY_HDR, "1B365D", status_col="pg_correlacion_estado")
    write_sheet("dim_ospas", dim_ospas, NAVY_HDR, "1B365D", status_col="pg_correlacion_estado")
    write_sheet("dim_eventos", dim_eventos, NAVY_HDR, "1B365D")
    write_sheet("fact_asistencias", fact_asistencias, NAVY_HDR, "2B547E")
    write_sheet("quarantine_registros", quarantine_df, AMBER_HDR, "B45309")
    write_sheet("OSPAs_Excluidas_y_No_OSPA", excl_ospas_df, AMBER_HDR, "B45309")
    write_sheet("Auditoria_Valores_Anulados", audit_discarded_df, AMBER_HDR, "D97706")
    write_sheet("Sinonimias_Actores_PG", syn_act_df, SLATE_HDR, "2E7D32", status_col="estado_correlacion")
    write_sheet("Sinonimias_Orgs_PG", syn_osp_df, SLATE_HDR, "2E7D32", status_col="estado_correlacion")
    write_sheet("PG_Actores_Sin_Match", pg_act_unmatched, SLATE_HDR, "475569")
    write_sheet("PG_Orgs_Sin_Match", pg_org_unmatched, SLATE_HDR, "475569")
    write_sheet("Raw_salida_pdf24_Bronze", raw_bronze, BRONZE_HDR, "64748B", status_col="destino_gold")

    xlsx_path = out_dir / excel_filename
    wb.save(xlsx_path)

    print(
        f"[Fases 5-7 + PG] OK en {time.time() - t0:.1f}s | "
        f"dim_actores={len(dim_actores)}, dim_ospas={len(dim_ospas)}, dim_eventos={len(dim_eventos)}, "
        f"fact={len(fact_asistencias)}, quarantine={len(quarantine_df)} | "
        f"tau_otsu={tau_otsu:.3f} (alta_part={int(dim_actores['alta_participacion'].sum())}) | "
        f"Excel={xlsx_path} (13 pestañas)"
    )

# ==============================================================================
# EJECUCIÓN DEL PIPELINE COMPLETO
# ==============================================================================

# 1. Generar tablas HITL (fases 0-4)
run_stage_hitl(Path("salida_pdf24.csv"), Path("."))

# 2. Arquitectura campeona (Track A <-> Track B)
run_champion_pipeline(
    "salida_pdf24.csv",
    "validacion_eventos_v2.csv",
    "validacion_actores_ambiguos_v2.csv",
    "validacion_actores_campeon.csv",
    "validacion_ospas_campeon.csv",
)

# 3. Evaluación de algoritmos
df = pd.read_csv("salida_pdf24.csv", dtype=str, keep_default_na=False)
df_w = df[~df["observacion_visual"].isin(["FILA_VACIA", "ILEGIBLE"])].copy().reset_index(drop=True)
clean_gold = df_w[
    (df_w["estado_confianza"] == "VERIFICADO")
    & (df_w["observacion_visual"] == "OK")
    & (df_w["dni_status"] == "OK_8_DIGITS")
    & (df_w["apellido_paterno"] != "")
    & (df_w["apellido_materno"] != "")
    & (df_w["nombres"] != "")
    & (~df_w["apellido_paterno"].str.contains(r"\d|@|,", regex=True))
    & (~df_w["apellido_materno"].str.contains(r"\d|@|,", regex=True))
    & (~df_w["nombres"].str.contains(r"\d|@|,", regex=True))
].copy().reset_index(drop=True)

run_structural_dni_audit(df)
emp_ocr = learn_empirical_ocr_costs(df_w)
sim_emp = make_ocr_sim(emp_ocr)

run_benchmark_A1(clean_gold)
run_benchmark_A2(clean_gold, sim_emp)
run_benchmark_B1(df_w, sim_emp)

# 4. Pipeline Gold integrado (fases 5-7 + PostgreSQL + Excel)
run_gold_fases_5_a_7(
    raw_pdf24_csv=DEFAULT_PATHS["raw_pdf24"],
    val_eventos_csv=DEFAULT_PATHS["val_eventos"],
    val_actores_csv=DEFAULT_PATHS["val_actores"],
    val_ospas_csv=DEFAULT_PATHS["val_ospas"],
    pg_actores_csv=DEFAULT_PATHS["pg_actores"],
    pg_orgs_csv=DEFAULT_PATHS["pg_organizaciones"],
    output_dir=DEFAULT_PATHS["output_dir"],
    excel_filename=DEFAULT_PATHS["excel_filename"],
)
