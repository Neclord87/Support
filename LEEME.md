# Portal de Soporte · guía de puesta en marcha

## Qué contiene
| Archivo | Para qué sirve |
|---|---|
| `index.html` | Portal: acceso, registro, recuperar contraseña, inicio con botones según rol |
| `rmas.html` · `calendario.html` · `claves.html` | Tus 3 webs actuales, ahora solo para administradores |
| `mis-rmas.html` | Distribuidores: ven solo SUS RMAs, anotaciones y descargan la etiqueta |
| `incidencias.html` | Crear incidencias y conversar; el admin las gestiona y cambia el estado |
| `usuarios.html` | Admin: aprobar/rechazar cuentas, asignar distribuidor y rol |
| `portal-core.js` | Acceso (login, sesión, guardia) y **registro de apps** |
| `portal-ui.js` · `portal.css` | Cabecera, temas de color, modo día/noche |
| `supabase_setup.sql` | Seguridad en Supabase (obligatorio) |
| `supabase_solicitudes.sql` | Solo si ya ejecutaste el SQL anterior: añade las solicitudes de RMA |

Súbelos todos **a la misma carpeta** de tu dominio (con https).

## Pasos (en este orden)
1. **Sube los archivos** al dominio.
2. En Supabase → *Authentication → URL Configuration*: pon la URL del portal en *Site URL* y añádela en *Redirect URLs* (los correos de confirmación y de «olvidé mi contraseña» vuelven ahí).
3. En Supabase → *SQL Editor*: pega `supabase_setup.sql` y ejecútalo.
   ⚠ A partir de aquí las webs antiguas, abiertas sin iniciar sesión, dejan de leer y escribir datos. Es lo buscado.
4. Abre el portal, **regístrate con tu correo** y confirma el email.
5. Vuelve al SQL Editor y ejecuta, con tu correo: `update public.profiles set role='admin', status='approved' where email='TU_CORREO';`
6. Entra al portal. Verás los 5 botones de administrador. El resto de cuentas las apruebas en **Usuarios**.

## Solicitar RMA (distribuidores)
1. El distribuidor pulsa **＋ Solicitar RMA** en *Mis RMAs* y rellena el mismo formulario (nº de serie, modelo, motivo y descripción obligatorios; contacto y ficheros opcionales).
2. Tú ves un contador rojo en **📥 Solicitudes** (web de RMAs) y un aviso en el botón «Gestión de RMAs» del portal.
3. **Aprobar** crea el RMA con su número y lo asigna a ese distribuidor: lo ve en *Mis RMAs* y descarga la etiqueta. **Rechazar** permite escribir un motivo que él verá.
4. Para activarlo: ejecuta `supabase_solicitudes.sql` (o el script completo si es una instalación nueva) y sube los archivos actualizados.

## Cómo funciona la seguridad
- La protección real está en la base de datos, no en ocultar páginas: `epelsa_data` (RMAs, calendario, claves) solo responde a administradores aprobados.
- Un distribuidor nunca descarga tus datos: la función `mis_rmas()` filtra en el servidor por su distribuidor y solo devuelve número, fecha, estado, modelo, nº de serie y anotaciones.
- Nadie puede cambiarse el rol ni aprobarse a sí mismo.
- La asignación se compara sin acentos ni mayúsculas («pesajes garcia» = «Pesajes García»). «Pesajes García S.L.» sería otro distribuidor distinto.

## Niveles de acceso (v2)

| Nivel | Qué puede hacer |
|---|---|
| ★ **Administrador principal** (`owner`) | Todo lo del administrador + **Registro de actividad** + conceder/retirar el rol de administrador. Solo puede existir **uno** y solo se concede desde Supabase (SQL), nunca desde la web. |
| **Administrador** (`admin`) | Ve y edita RMAs, Calendario, Passwords, Usuarios (no a otros administradores), Incidencias y Solicitudes. Pulsa **✏️ Modo edición** (sin PIN) para editar. |
| **Empleado** (`tech`, antes «Técnico») | Ve **todo** como un administrador (excepto el Registro de actividad), pero **no puede editar ni eliminar nada**. Aparece la etiqueta «👁 Solo consulta». |
| **Usuario** (`user`) | Incidencias, Mis RMAs y Solicitar RMA (como hasta ahora). |

**Cómo se activa (en este orden):**
1. Sube a GitHub todos los archivos de esta versión (incluidos `portal-roles.js` y `actividad.html`).
2. En Supabase › SQL Editor, ejecuta `supabase_roles.sql` (una vez; se puede repetir sin problema).
3. Ejecuta aparte, con **tu** correo: `update public.profiles set role = 'owner', status = 'approved' where email = 'tu_correo@ejemplo.com';`
4. Entra en el portal (Ctrl+F5). Verás ★ junto a tu nombre y la tarjeta «Registro de actividad».
5. Desde **Usuarios** puedes cambiar a otras personas a Técnico / Administrador (lo de Administrador solo lo puede hacer el principal).

**El PIN desaparece**: el modo edición lo decide el rol, y lo impone la base de datos (RLS), no el navegador. `supabase_roles.sql` también borra los PIN que estaban guardados en la base de datos.

**Registro de actividad** (`actividad.html`, solo el principal): el servidor anota automáticamente altas, cambios y borrados de RMAs, calendario, claves (solo el *nombre del campo*, nunca su contenido), usuarios, incidencias y solicitudes, además de cuándo se activa el modo edición. Permite filtrar, exportar a CSV y borrar entradas de más de 30 días.

## Avisos por email y resumen del inicio (v3)

**Resumen del inicio**: arriba de las tarjetas aparecen contadores (RMAs abiertos, incidencias sin responder, solicitudes y cuentas pendientes). Los distribuidores ven los suyos (mis RMAs abiertos, mis incidencias activas, mis solicitudes).

**Avisos por email** (solo el ★ principal, tarjeta «Avisos por email»). Los correos los envía la propia base de datos, sin servidor adicional:
1. Ejecuta `supabase_avisos.sql` en el SQL Editor (una vez; después de `supabase_roles.sql`).
2. Crea una cuenta gratuita en **Brevo**, verifica tu correo remitente y genera una **clave API** (la tarjeta lo explica paso a paso).
3. En el portal › Avisos por email: pega la clave, escribe el remitente y los correos del equipo, marca los avisos que quieres y **Activar**. Pulsa «Enviar correo de prueba».
4. «Últimos envíos» muestra el código que devuelve Brevo (201 = enviado; 401 = clave incorrecta; 400 = remitente no verificado).

| Aviso | Quién lo recibe |
|---|---|
| Nueva incidencia · respuesta del distribuidor · nueva solicitud de RMA · nueva cuenta pendiente | Equipo |
| Respuesta de Soporte · cambio de estado de la incidencia · solicitud aprobada/rechazada · cambio de estado de un RMA · cuenta aprobada | Distribuidor |

La clave API se guarda en una tabla cerrada: ni la web ni los demás usuarios pueden leerla (la pantalla solo indica si hay una guardada). Si falla el envío, la operación original (crear la incidencia, etc.) nunca se bloquea.

## Migrar a otro alojamiento
- **Las páginas** son archivos estáticos: valen en cualquier hosting (GitHub Pages, Netlify, un servidor propio, IIS/Apache/Nginx…). Solo hay que copiar la carpeta.
- **La conexión** está en un único sitio: `CFG` (URL y clave pública) al principio de `portal-core.js`. Si cambias de proyecto/servidor, se cambia ahí y en nada más.
- **Los datos**: en `actividad.html` › **💾 Copia de seguridad (JSON)** se descargan todas las tablas del portal (datos de RMAs/calendario/claves, usuarios, incidencias, solicitudes y registro). Para una copia completa de la base de datos también sirve `pg_dump` (Supabase › Project Settings › Database) y, para montarlo en otro servidor, Supabase es de código abierto y se puede autoalojar.

## Añadir páginas nuevas
Sube el `.html` junto al portal y añade una línea en `APPS` de `portal-core.js` (nombre, icono, archivo y roles). En la página nueva basta con:
```html
<script src="portal-core.js"></script>
<script>PortalAuth.guard({roles:['admin']}).then(me=>{ /* tu código */ });</script>
```

## Avisos
- Las webs antiguas siguen guardando una copia en el navegador (localStorage). En un ordenador compartido, usa «Salir» y no dejes datos de administración en equipos ajenos.
- Si en Supabase tienes activada la confirmación por correo (por defecto sí), los nuevos usuarios deben confirmar el email antes de poder entrar.
- Cambia en Supabase los límites de envío de correos si esperas muchos registros: el servicio gratuito limita los emails de confirmación por hora.

## Incidencias v2 (adjuntos, notas internas, enlace a RMA)
- Ejecutar `supabase_incidencias.sql` en el SQL Editor de Supabase (es repetible sin riesgo).
- Adjuntos: hasta 5 archivos por envío, 5 MB cada uno (imágenes, PDF, TXT/LOG, CSV, ZIP, Word, Excel). Se guardan en un bucket **privado** `incidencias` de Supabase Storage; se abren con enlaces firmados de 60 s.
- Notas internas: solo las crea/ve el personal (el distribuidor ni las ve ni recibe aviso por email); sus adjuntos tampoco.
- RMA relacionado: el distribuidor elige uno de sus RMAs al crear la incidencia; el personal puede abrir ese RMA desde la incidencia y el administrador vincularlo/cambiarlo.
- Filtro por prioridad para el personal.
- **Copia de seguridad**: el JSON de «Registro de actividad» incluye la tabla `incidencia_adjuntos` (metadatos), pero **los archivos están en Storage** y hay que copiarlos aparte (panel de Supabase → Storage, o su API compatible con S3). Al migrar de alojamiento, copia también el bucket `incidencias`.

## Calendario: peticiones con aprobación + carrusel de inicio (v13)
- Ejecutar `supabase_calendario.sql` (crea `cal_peticiones` y amplía `resumen_portal()`; repetible).
- Cualquier perfil de personal (técnico, admin, principal) puede pulsar «🙋 Pedir vacaciones / días» en Calendario › Solicitudes. La petición queda **Pendiente**.
- Un administrador, en modo edición, pulsa «✅ Aprobar»: se abre el formulario normal del calendario ya rellenado (elige el empleado del calendario; se aplican los límites de días/horas) y al guardar la petición pasa a **Aprobada**. «❌ Rechazar» pide un motivo opcional.
- La página de inicio muestra un carrusel con los avisos (primero los que requieren acción); incluye «Solicitudes de vacaciones por aprobar».
- Tabla `cal_peticiones`: incluida en el copiado/migración como cualquier otra tabla de `public`.
- **Avisos por email del calendario** (ya incluidos en `supabase_calendario.sql`; requieren los avisos activados en «Avisos por email»): al crearse una petición se avisa a los destinatarios configurados (los administradores que aprueban); al aprobarse o rechazarse, se avisa a quien la pidió. Cada aviso se activa/desactiva en la página de Avisos.

## Incidencias v3 (estados Pendiente · Por confirmar · Resuelto, prioridad automática, reaperturas)
Ejecutar `supabase_incidencias2.sql` y después `supabase_calendario.sql` (repetibles). Estados: Pendiente (esperando a Soporte) · Por confirmar · Resuelto (final). Prioridad automática por antigüedad: mismo día Baja, +1 Normal, +2 Alta, +3 Crítica.
- El distribuidor solo escribe cuando Soporte ha respondido; al escribir, el ticket vuelve a «Abierta». No fija la prioridad.
- Responden, cambian estado y prioridad: técnicos, administradores y principal. Eliminar: solo el principal (✏️ Modo edición).
- Categoría (Consulta/Hardware/Software/Etiquetas/Otros) y nº de serie obligatorios. Modelos: catálogo compartido con RMAs.
- «Reabrir» crea una incidencia NUEVA (`reabierta_de`) con el mismo modelo y nº de serie; el personal la ve en «Reabiertas».

## Documentación y Actualizaciones (repositorio)
- Ejecutar `supabase_repositorio.sql` (crea la tabla `repo_items` y el bucket privado `repositorio`). Subir: `portal-repo.js`, `documentacion.html`, `actualizaciones.html`, `portal-roles.js`.
- Ver y descargar: cualquier cuenta aprobada (lo marcado «🔒 solo personal» solo lo ve el personal). Subir/editar fichas: administradores y principal. Eliminar: solo el principal (✏️ Modo edición).
- Migrar el almacenamiento: los ficheros se acceden solo por `path`. Para cambiar de proveedor (R2, B2, servidor propio) copia el bucket manteniendo los paths y reescribe `upload()`, `signedUrl()` y `removeFile()` en `portal-repo.js`.
- Límite por archivo: 50 MB en el plan Free de Supabase (constante `MAXB` en `portal-repo.js`).

## Ayuda · Chat con Soporte
- Ejecutar `supabase_chat.sql` (antes que `supabase_calendario.sql`, que añade «chats sin atender» al resumen). Subir `ayuda.html`, `portal-ui.js`, `portal-roles.js`, `index.html` y el resto de páginas (cambia `?v=2026-12-12e`).
- Un chat continuo por cuenta. Responden solo administradores (se muestra su nombre); los técnicos hablan con los administradores. Ventana flotante «¿Necesitas ayuda?» abajo a la izquierda en todas las páginas (`PortalUI.help`).
- Los mensajes se actualizan consultando cada 4 s (sin servicios externos, fácil de migrar). «Soporte en línea» = personal con el portal abierto en los últimos 3 minutos.
- Adjuntos en el bucket privado `chat` (5 MB).

## Acceso, registro y usuarios (v34)
- `supabase_usuarios.sql`: eliminar cuentas solo el administrador principal; guarda teléfono y fecha de aceptación de la política de privacidad.
- `politica-privacidad.html` es un BORRADOR: sustitúyelo por el texto oficial de Grupo Epelsa (o cambia el `src` del iframe `#pol-fr` en `index.html`).
- Las contraseñas se guardan cifradas (hash irreversible) y no se pueden mostrar; los administradores usan «🔑 Restablecer contraseña» (envía el enlace por correo).


## v2.1 · Calendario de Empleo y departamentos
- «Calendario Laboral» pasa a llamarse **Calendario de Empleo**; el nivel «Técnico» pasa a llamarse **Empleado** (el valor interno sigue siendo `tech`).
- **SQL:** ejecutar `supabase_departamentos.sql` (añade `profiles.departamento`, obliga a elegir departamento al dar el rol Empleado/Administrador o aprobarlo, y crea `set_mi_departamento`).
- En **Usuarios** hay una columna *Departamento*: es obligatoria para aprobar/guardar a un Empleado o Administrador.
- Al abrir el Calendario un administrador, cada empleado/administrador con departamento se **añade automáticamente** (nombre, departamento, correo; 22 días, 22,5 h, 16 h por defecto). El departamento del perfil manda: si se cambia en Usuarios, se actualiza en el calendario.
- Un **Empleado** solo ve su departamento (personas, eventos y peticiones); administradores y principal ven todos. Quien no tenga departamento (p. ej. el principal) ve un aviso para elegirlo.
- Nota: la restricción por departamento es de la interfaz; los datos del calendario siguen en `epelsa_data`, legibles por el personal.

## Numeración de versiones (desde la 2.0)
Formato `2.X.Y`: cada cambio pequeño suma 1 a la última cifra (2.3.1, 2.3.2… hasta 2.3.9); si en una entrega hay varios cambios, se suman todos. Al pasar del 9 se sube la cifra del medio (2.4.0). Un cambio grande sube la cifra del medio. Se edita en `portal-ui.js` → `appVersion`.

## 2.3.5 · Base de datos
- Se quita el punto de estado de Supabase de RMAs, Calendario y Passwords.
- Nueva sección **Ajustes de Administrador → Base de datos** (solo administrador principal, a la izquierda de Registro de actividad): estado en vivo (Auth, REST y tablas, con latencia; se refresca cada minuto), conexión actual, probador de otro proyecto Supabase con generación de las dos líneas para `portal-core.js` y guía de migración. Rechaza claves secretas.

## 2.4.1
- Registro de actividad: los administradores pueden verlo y exportarlo (CSV); la copia de seguridad y el borrado siguen siendo solo del principal. SQL: `supabase_actividad_admin.sql`.
- Tuerca de Ajustes junto al logo (no aparece en Incidencias, Documentación ni Actualizaciones). Botón de apagado solo en la cabecera, con ventana de confirmación.
- Paleta: botón flotante abajo a la derecha (inicio de sesión y página principal) que abre un globo circular con los temas y el interruptor día/noche en el centro.

## 2.4.3 · Permisos del Empleado (fase 1)
- El Empleado puede **abrir RMAs** y **generar hojas de claves** (resto en solo consulta), además de responder y resolver incidencias. SQL: `supabase_empleado.sql` (escritura del personal solo en los registros `rma_all` y `algo_all`).
- Pendiente (fase 2, v2.5/2.6): nuevo chat (contactos del personal, usuarios solo con personal en línea sin ver el rol, mensajes offline solo del personal) y, a futuro, documentación propuesta por Empleados con aprobación de un administrador.

## 2.5.0 · Chat nuevo (conversaciones 1 a 1)
- SQL (por este orden): `supabase_chat2.sql`, luego `supabase_calendario.sql` y `supabase_avisos.sql` (actualizan `resumen_portal`). El chat anterior (chat_hilos/chat_msgs) queda sin usar.
- **Administrador y Empleado**: pestaña *Contactos* con todas las cuentas aprobadas (con rol, departamento/empresa y punto verde si están en línea); pueden escribir a cualquiera, esté en línea o no (el mensaje queda guardado).
- **Usuario**: solo ve al personal que está **en línea** (nombre y departamento, sin rol ni correo) y solo puede escribirle mientras siga en línea; no puede hablar con otros usuarios ni dejar mensajes offline.
- «En línea» = señal de la web en los últimos 3 minutos (todas las cuentas la envían). Insignia y sonido de mensajes nuevos para todos.
- La portada avisa de «Chats sin leer» al personal. Se actualizan la copia de seguridad y el estado de la base de datos con las tablas nuevas.

## 2.5.2 · Móvil
- Login: el emblema animado se ve también en pantallas pequeñas y apaisadas (tamaño reducido).
- RMAs, Hojas de claves y Calendario: cabecera en dos filas con botones desplazables, tablas con scroll horizontal propio y pestañas desplazables; sin desbordes laterales.

## v2.6.3 · Chat y incidencias
- SQL (por este orden, repetible): `supabase_chat3.sql` y `supabase_incidencias3.sql`.
- Chat: botón 🗑 Borrar conversación (borra mensajes, imágenes y notas de voz para las dos personas), vista previa de imágenes con ampliación y notas de voz 🎤 (el navegador pedirá permiso de micrófono).
- Incidencias: cada incidencia se puede asignar («Asignármela», liberar, o un administrador asigna a otra persona). Se guarda quién la lleva y quién la resolvió; el usuario lo ve. «Mi historial» muestra tus pendientes y resueltas.
- Ajustes → Registro de incidencias: estadísticas con gráficas por persona, mes, categoría y estado, tabla de registro y exportación CSV.
