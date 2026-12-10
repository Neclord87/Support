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

Súbelos todos **a la misma carpeta** de tu dominio (con https).

## Pasos (en este orden)
1. **Sube los archivos** al dominio.
2. En Supabase → *Authentication → URL Configuration*: pon la URL del portal en *Site URL* y añádela en *Redirect URLs* (los correos de confirmación y de «olvidé mi contraseña» vuelven ahí).
3. En Supabase → *SQL Editor*: pega `supabase_setup.sql` y ejecútalo.
   ⚠ A partir de aquí las webs antiguas, abiertas sin iniciar sesión, dejan de leer y escribir datos. Es lo buscado.
4. Abre el portal, **regístrate con tu correo** y confirma el email.
5. Vuelve al SQL Editor y ejecuta, con tu correo: `update public.profiles set role='admin', status='approved' where email='TU_CORREO';`
6. Entra al portal. Verás los 5 botones de administrador. El resto de cuentas las apruebas en **Usuarios**.

## Cómo funciona la seguridad
- La protección real está en la base de datos, no en ocultar páginas: `epelsa_data` (RMAs, calendario, claves) solo responde a administradores aprobados.
- Un distribuidor nunca descarga tus datos: la función `mis_rmas()` filtra en el servidor por su distribuidor y solo devuelve número, fecha, estado, modelo, nº de serie y anotaciones.
- Nadie puede cambiarse el rol ni aprobarse a sí mismo.
- La asignación se compara sin acentos ni mayúsculas («pesajes garcia» = «Pesajes García»). «Pesajes García S.L.» sería otro distribuidor distinto.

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
