// Taxonomía de habilidades compartida por el script de datos, el servidor y el navegador.
// El kit no trae un campo de habilidades: se infieren del texto con estas expresiones
// (sobre texto en minúsculas y sin tildes). Es una inferencia, y la interfaz lo dice.
export const SKILLS = [
  { id: 'programacion', label: 'Programación de software', re: /desarrollador|desarrolladora|programador|programadora|ingenier[oa]s? de software|ingenier[oa] informatic|software engineer|bootcamp de desarrollo|desarrollo web/ },
  { id: 'backend', label: 'Backend y APIs', re: /backend|back-end|microservici|\bapis?\b|\bjava\b|node|spring|servidor/ },
  { id: 'frontend', label: 'Frontend web', re: /front-?end|desarrollo web|react|javascript|typescript|angular|\bvue\b|maquetacion/ },
  { id: 'fullstack', label: 'Full stack', re: /full ?stack/ },
  { id: 'movil', label: 'Apps móviles', re: /movil|\bios\b|android/ },
  { id: 'datos', label: 'Análisis de datos y BI', re: /datos|\bdata\b|\bbi\b|cuadros? de mando|\bsql\b|analitica de |dashboard/ },
  { id: 'ia_ml', label: 'IA y machine learning', re: /machine learning|aprendizaje automatico|ciencia de datos|data scien|modelos predictivos|biologia computacional|\bia\b generativa/ },
  { id: 'cloud', label: 'Cloud, DevOps y SRE', re: /\bsre\b|devops|platform engineer|plataforma interna|kubernetes|\bcloud\b|en la nube|infraestructura (cloud|tecnologica)|\baws\b/ },
  { id: 'seguridad', label: 'Ciberseguridad', re: /ciberseguridad|seguridad informatica|ingenier[oa] (senior )?de seguridad/ },
  { id: 'qa', label: 'QA y testing', re: /\bqa\b|тестирован|testing|pruebas automat|automatizacion de pruebas|calidad del software/ },
  { id: 'producto', label: 'Gestión de producto', re: /product manager|producto digital|roadmap|discovery|\bpm\b de/ },
  { id: 'ux', label: 'UX/UI y research', re: /\bux\b|\bui\b|diseno de producto|disenador de producto|usabilidad|accesibilidad|investigacion de usuari/ },
  { id: 'diseno_visual', label: 'Diseño visual y marca', re: /diseno grafico|disenador grafico|disenadora grafica|graphic design|diseno de logotipos|direccion artistica|art direction|ilustra|director de arte|branding|identidad visual/ },
  { id: 'liderazgo_tec', label: 'Liderazgo técnico', re: /\bcto\b|tech lead|staff|lider tecnic|responsable de equipo|dirige un equipo|jefe de equipo/ },
  { id: 'emprendimiento', label: 'Emprender y montar negocio', re: /cofundador|fundador|startup|\bceo\b|su propia empresa/ },
  { id: 'ventas', label: 'Ventas B2B', re: /account executive|ejecutivo de cuentas|ventas|(ejecutivo|director|directora|asesor|asesora|area|responsable) comercial|desarrollo de negocio|export manager/ },
  { id: 'customer_success', label: 'Customer success', re: /customer success|atencion al cliente|soporte a clientes/ },
  { id: 'growth', label: 'Growth y marketing digital', re: /growth|marketing|medios sociales|social media|community manag|\bseo\b|adquisicion|campanas|community manager|creador de contenido/ },
  { id: 'gestion_proyectos', label: 'Gestión de proyectos', re: /project manager|gestion de proyectos|jefe de proyectos|jefa de proyectos|coordinador de proyectos|coordinadora de proyectos/ },
  { id: 'finanzas', label: 'Finanzas y control', re: /finanzas|financ|accounting|contab|fiscal|auditor|auditoria|\bfico\b|tesoreria/ },
  { id: 'regulacion', label: 'Regulación y cumplimiento', re: /regulac|cumplimiento normativo|compliance|normativa europea|abogad|derecho|asesoria juridica|legal counsel|legislacion/ },
  { id: 'pagos', label: 'Pagos y fintech', re: /pagos|fintech|banca|bancari/ },
  { id: 'salud', label: 'Salud y datos clínicos', re: /salud|clinic|hospital(es)?\b|medic|sanitari|atencion primaria/ },
  { id: 'videojuegos', label: 'Desarrollo de videojuegos', re: /videojuego|\bunity\b|\bunreal\b|estudio indie/ },
  { id: 'sap', label: 'SAP y ERP', re: /\bsap\b|\berp\b/ },
  { id: 'reclutamiento', label: 'Selección de talento', re: /recruit|talent acquisition|talent sourcer|headhunt|seleccion de personal|tecnica de seleccion/ },
  { id: 'comunicacion', label: 'Comunicación y contenidos', re: /comunicacion|redact|contenidos|periodis/ },
  { id: 'rrhh', label: 'Recursos humanos', re: /recursos humanos|\bhr\b|rr\. ?hh|people (partner|ops)/ },
  { id: 'hosteleria', label: 'Cocina y hostelería', re: /cocina|hosteleria|restaur|hotel|catering|gastronom|culinar|food (&|and) beverage|\bchef\b|alimentacion y bebidas|banquete/ },
  { id: 'ingenieria_industrial', label: 'Ingeniería industrial y de procesos', re: /ingenieria (industrial|de procesos|mecanica|quimica)|process engineer|lean manufactur|mantenimiento industrial|climatizacion|produccion industrial|control de calidad industrial/ },
  { id: 'construccion', label: 'Construcción y arquitectura', re: /construccion|jefe de obra|jefe de produccion|arquitect|inmobiliari|real estate|estructuras|ingenieria civil/ },
  { id: 'foto_video', label: 'Fotografía y vídeo', re: /fotograf|videograf|photograph|videograph|audiovisual|premiere|lightroom/ },
];

export const SKILL_IDS = SKILLS.map(s => s.id);
export const skillLabel = id => SKILLS.find(s => s.id === id)?.label ?? id;

// Lo que un reto puede dar a quien lo resuelve, en los mismos términos que P10 del kit.
export const OBJETIVOS = [
  'Cambiar de trabajo', 'Aprender de gente de mi sector', 'Encontrar mentor/a', 'Conseguir clientes',
  'Conocer gente en mi ciudad', 'Preparar entrevistas con alguien de dentro', 'Ganar visibilidad',
  'Cambiar de sector', 'Encontrar proveedores o partners', 'Encontrar cofundador/a o socios',
  'Contratar talento', 'Levantar inversión',
];

export const SENIORITY = ['Junior', 'Intermedio', 'Senior', 'Mánager', 'Director/a', 'C-level'];

export const plain = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Devuelve [{id, fuente}] con la primera fuente de texto donde aparece cada habilidad.
export function inferSkills(fuentes) {
  const out = [];
  for (const s of SKILLS) {
    const hit = fuentes.find(f => s.re.test(plain(f.texto)));
    if (hit) out.push({ id: s.id, fuente: hit.nombre });
  }
  return out;
}

// P22: lo que una persona puede ofrecer (opciones del cuestionario del kit).
export const OFRECES = [
  'Mentoría en mi campo', 'Presentar a gente de mi red', 'Revisar CV, portfolio o perfil',
  'Preparar entrevistas', 'Invertir o asesorar a startups', 'Dar trabajo o encargos',
];

// Qué objetivos de P10 cubre cada oferta de P22. Es una correspondencia hecha a mano por nosotros
// (el kit no la trae): es una inferencia y la interfaz lo dice.
export const CUBRE = {
  'Mentoría en mi campo': ['Encontrar mentor/a', 'Aprender de gente de mi sector'],
  'Presentar a gente de mi red': ['Conocer gente en mi ciudad', 'Conseguir clientes', 'Encontrar proveedores o partners', 'Encontrar cofundador/a o socios', 'Contratar talento', 'Levantar inversión'],
  'Revisar CV, portfolio o perfil': ['Cambiar de trabajo', 'Volver al mercado laboral'],
  'Preparar entrevistas': ['Preparar entrevistas con alguien de dentro', 'Cambiar de trabajo'],
  'Invertir o asesorar a startups': ['Levantar inversión'],
  'Dar trabajo o encargos': ['Conseguir clientes', 'Cambiar de trabajo', 'Encontrar proveedores o partners'],
};
