# Defensas de la idea

Documento vivo. Cada decisión de diseño lleva su defensa, sus puntos débiles y lo que no sabemos, para usarlo en la demo y al explicar el MVP. Se amplía a medida que salen preguntas nuevas.

Etiquetas: **[C]** confirmado en los datos o en una prueba, **[I]** inferencia nuestra, **[H]** hipótesis sin validar.

---

## 1. La idea en una frase

Pasar de conectar personas por perfiles a que se conozcan haciendo algo juntas. Una empresa describe el perfil que busca, Claude crea un reto ficticio de unas 2 horas, un equipo de personas complementarias lo resuelve y cada una sale con una ficha de lo que demostró. Para el usuario es networking, y para las empresas es una forma de ver trabajo real en lugar de leer un CV.

**Frase de pitch:** la empresa pide un perfil, el reto pone a esa persona en un equipo, y ese equipo está hecho de personas que quieren conocerse.

---

## 2. ¿Por qué el reto tiene 4 roles si la empresa busca uno?

**Defensa.**
- Nadie trabaja solo. Para ver cómo trabaja un contable hay que ponerlo con otros: cómo explica lo suyo, cómo se coordina, cómo decide.
- Los otros roles no son figurantes. Son personas reales con sus propios objetivos (clientes, mentor, aprender, cambiar de sector), y para ellas el reto es la razón de conocer gente. Ese es el producto.
- El emparejador no elige solo por encaje con el rol. Puntúa también la motivación, la reciprocidad (lo que ofrece cada uno cubre lo que busca el otro) y que sean conexiones nuevas.

**Punto débil.** Hoy el reto nace del perfil de la empresa, así que puede parecer que usamos a tres personas para evaluar a una. Se responde con lo que se llevan los tres: una ficha, contactos y un caso de portfolio.

**Alternativa más fiel a la idea [H].** Armar el reto primero desde las personas complementarias y que la empresa solo pueda mirar un rol. Es más difícil de demostrar.

---

## 3. Retos públicos: un reto sirve a varias empresas

**Defensa.**
- Un reto produce 4 fichas, no 1. Cualquier empresa que busque uno de los roles que no pidió la publicadora puede ver cómo trabaja esa persona, sin crear un reto nuevo.
- Resuelve el arranque en frío del directorio: se llena con retos que pagó otra empresa.
- Convierte el reto en un activo y no en un coste de una sola contratación.

**Riesgos y respuesta.**
- *Revela la necesidad de contratación.* El caso es ficticio, pero el rol y las habilidades no. Tres modos de publicación: privado, público anónimo, público con la marca de la empresa.
- *Aprovechamiento sin pagar [H].* Quien publica tiene unos días de acceso exclusivo y la marca de patrocinador. Las demás empresas pagan por contactar a la persona, no por ver el reto.
- *Fichas poco comparables.* Dos contables hicieron retos distintos. La salida es poder reabrir un reto con un equipo nuevo para tener varias fichas del mismo reto.

**Imprescindible.**
- El permiso lo da la persona y por niveles: nadie, solo la empresa del reto, o todas.
- Si una empresa se interesa por una ficha, la persona recibe el aviso y decide si responde. Es el contrapunto a los mensajes sin respuesta.

**Estado en el MVP.** Esto aún no está construido. Orden propuesto: selector de publicación, alcance de la ficha por persona y directorio por rol entre todos los retos públicos.

---

## 4. ¿En qué se distingue una ficha de un CV hecho con IA?

**Defensa.**
- Un CV adaptado con IA parte de la vacante y escribe lo que la empresa quiere oír. La ficha parte de lo que la persona hizo (sus mensajes y el entregable) y no se adapta a ninguna oferta.
- Cada frase de la ficha debe poder rastrearse hasta un mensaje o el entregable. El código descarta la evidencia que no existe.
- La empresa ve la evidencia al lado del resumen, de modo que puede verificarlo ella misma.
- No hay puntuaciones. Muestra lo que cada persona hizo, no una nota.

**Dato de apoyo [C].** 91 de 200 personas del kit dicen que reciben a menudo mensajes que parecen escritos con IA. Los reclutadores del kit cuentan que sus mensajes se pierden entre mensajes iguales.

**Punto débil.** Si los participantes usan IA dentro del reto, la ficha mide en parte cómo usan IA. No es malo, pero hay que decirlo y marcarlo en la ficha.

---

## 5. Confirmación de compañeros

**Defensa.** Es opcional y suma, como las validaciones de LinkedIn. La ficha es visible sin confirmaciones. Cada compañero real puede confirmar frases concretas con la evidencia delante, y la ficha muestra "confirmado por N de M".

**Por qué no se infla como en LinkedIn [I].** Solo confirman quienes trabajaron en ese reto, y lo hacen sobre una frase concreta, no sobre una etiqueta suelta.

**Estado.** Construido. Los compañeros simulados no confirman y esas fichas se marcan como de ejemplo.

---

## 6. Los datos de la demo

**Qué usamos.**
- **Kit de Nova [C]:** 200 personas simuladas con objetivos (P10), a quién quieren conocer (P11), qué ofrecen (P22), frustraciones y relaciones (415). Se usa como evidencia del problema.
- **Perfiles híbridos [C]:** 28 perfiles de Valencia que combinan datos reales anonimizados del MCP de Nova (puesto, empresa, años, estudios, habilidades) con las intenciones de una persona del kit, adaptadas por Claude. Son los más parecidos a lo que tendría el producto en producción, y la app trabaja solo con ellos.
- **Reglas de coherencia [C]:** el nivel sale del título de Nova o de sus años de experiencia (menos de 4 años Junior, de 4 a 9 Intermedio, 10 o más Senior). Un Senior no busca mentor ni su primer empleo, y quien no está abierto a trabajar no busca cambiar de empleo. El código lo comprueba y reintenta con Claude hasta 4 veces.

**Hay que decirlo claro en la demo.** Los perfiles no son personas reales: son un compuesto de datos de Nova con intenciones simuladas. La pantalla lo marca como "Perfil híbrido · Nova + kit". En la sala, los compañeros los interpreta Claude. En producción, el usuario declara sus intenciones al registrarse.

**Por qué mezclar así [I].** Nova tiene quién existe y qué sabe hacer. No tiene qué quiere cada persona ni qué ofrece. Esas intenciones son la capa que añadimos nosotros.

**Límites conocidos [C].**
- Solo 11 de 415 relaciones del kit sobreviven entre los 28 híbridos, casi todas débiles, así que casi todo sale como "conexión nueva".
- Con 28 personas de Valencia, un reto da de 0 a 3 candidatos por rol.
- Las habilidades se leen de las habilidades de Nova con expresiones regulares y pueden salir algunas sin sentido.

---

## 7. Encaje con Nova

**Defensa.** Nova pone la red de candidatos y nosotros la capa de prueba de trabajo. Cuando una empresa no encuentra fichas para un rol, el MCP de Nova sugiere perfiles externos para invitarlos a un reto. Nunca se contacta a nadie sin permiso.

**Qué sabemos del MCP [C].** Búsquedas por rol, ciudad y empresa; cada perfil trae puesto, ciudad, años y porcentaje de encaje, y los detalles (habilidades, idiomas, experiencias) se piden con una llamada por perfil. No hay intenciones ni relaciones. Los perfiles de la cuenta de pruebas llegaron anonimizados.

**Sin confirmar [H].** Si se puede contactar a un perfil público de Nova, cómo gestiona Nova el consentimiento, y cuánto cuesta cada búsqueda en créditos.

---

## 8. Quién paga y por qué

**Hipótesis [H], sin validar.**
- **Empresas:** pagan por publicar retos y por buscar fichas. Lo que compran es ver cómo trabaja un candidato antes de contratarlo.
- **Usuarios:** la plataforma sería gratuita para participar. Pagarían por servicios extra. El kit dice que 81 de 200 pagarían algo de su bolsillo.
- **Nova:** vendería esto como una función dentro de su producto, sin competir con él. Nova trae la red y nosotros la prueba de trabajo.

**Competencia que hay que tener presente.** Herramientas de networking con IA, buscadores de talento y plataformas de retos para contratar. Nuestra diferencia es que une las dos cosas: el usuario viene a conocer gente y la bolsa de empleo es el efecto secundario.

---

## 9. Trabajo gratis y privacidad

- **Trabajo gratis [C]:** el reto es siempre un caso ficticio o análogo y está marcado como tal. Nunca es un problema real de la empresa.
- **Consentimiento [C]:** cada persona decide si su ficha es visible y para quién. Antes del reto solo se ven rol, ciudad, nivel y habilidades.
- **Perfiles externos:** solo se sugieren, sin contactar a nadie.
- **Riesgo legal [I, de memoria, a verificar]:** evaluar candidatos con IA puede entrar en la categoría de alto riesgo del reglamento europeo de IA. Por eso no hay puntuaciones, se muestra evidencia y la decisión es humana.

---

## 10. Preguntas difíciles del jurado

**¿Quién va a dedicar 2 horas a un reto con desconocidos?** No lo sabemos todavía. En el kit solo 13 de 200 mencionan colaborar de forma explícita. Pero 74 de 200 buscan clientes, socios o cofundador, cosas que se consiguen trabajando juntos. La prueba es hacer 3 o 4 retos con personas reales y medir si repiten.

**¿Qué pasa al principio, sin usuarios?** Es el riesgo principal. El reto público ayuda a que cada reto sirva a varias empresas. La demo arranca con 28 perfiles simulados y lo decimos.

**¿Un resumen de IA no vuelve al mismo problema?** No, porque parte de lo que hizo la persona y no de la vacante, y lo hace rastreable hasta su evidencia. La empresa puede verlo.

**¿Por qué una empresa pagaría por esto y no por un buscador de perfiles?** Porque ve cómo trabaja una persona, no cómo se describe. Es una hipótesis que hay que validar con empresas.

**¿La ficha tiene valor real?** No lo sabemos. Es la apuesta más importante y la primera que probaríamos con personas reales.

---

## 11. Lo que no sabemos (decirlo suma credibilidad)

1. Si hay demanda real de hacer retos con desconocidos.
2. Si la ficha de un reto de 2 horas es una señal fiable.
3. Cómo arrancan a la vez usuarios y empresas.
4. Si las empresas pagarían y cuánto.
5. Cómo se contacta de forma legal a quien no se ha registrado.
6. Si la calidad del emparejador mejora con los pesos actuales (30/20/15/15/20). Son una hipótesis.

---

## 12. Qué enseñar en la demo

1. Una empresa describe un perfil y Claude crea el reto (con el contador y el caso ficticio marcado).
2. El equipo propuesto con su porqué: quién encaja, qué se llevan los demás, conexiones nuevas.
3. Los perfiles recomendados con su etiqueta de híbrido.
4. La sala, la ficha con su evidencia y la confirmación de un compañero.
5. El directorio, y cómo otra empresa vería a un rol que ella no pidió (cuando esté construido).
6. Cerrar con lo que no sabemos y cómo lo probaríamos.
