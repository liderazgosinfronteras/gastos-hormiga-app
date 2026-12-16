# Gastos Hormiga: guía para ponerla en línea

App web instalable en el celular. Cada persona entra con su correo y ve solo sus datos.

## Qué hay en esta carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La app (pantallas, panel, alertas de gastos hormiga) |
| `plataforma.js` | Conecta la app con Supabase (login y datos) y con la IA |
| `config.js` | Aquí pegas los datos de tu Supabase |
| `api/ia.js` | Función en Vercel que llama a Claude con tu clave secreta |
| `supabase.sql` | Crea las tablas en Supabase |
| `manifest.webmanifest`, `sw.js`, `icons/` | Hacen que se pueda instalar en el celular |

## Pasos

1. **Abrir en VS Code.** Descomprime la carpeta, abre VS Code y usa *Archivo > Abrir carpeta*.
2. **Crear Supabase (base de datos y login).** Crea una cuenta gratis en supabase.com y un proyecto nuevo (región São Paulo).
3. **Crear las tablas.** En Supabase: *SQL Editor > New query*, pega todo `supabase.sql` y presiona *Run*.
4. **Copiar tus datos.** En Supabase: *Project Settings > API*. Copia *Project URL* y la clave *anon public* en `config.js`.
5. **Clave de la IA.** Crea una cuenta en console.anthropic.com, carga saldo (con USD 5 alcanza para mucho) y crea una *API key*. No la pegues en ningún archivo.
6. **Subir a GitHub.** Crea un repositorio y sube la carpeta (desde VS Code: ícono de *Source Control > Publish to GitHub*).
7. **Publicar en Vercel.** En vercel.com entra con GitHub, *Add New > Project* y elige el repositorio. En *Environment Variables* agrega:
   - `SUPABASE_URL` (la misma de config.js)
   - `SUPABASE_ANON_KEY` (la misma de config.js)
   - `ANTHROPIC_API_KEY` (la del paso 5)

   Luego presiona *Deploy*.
8. **Avisar a Supabase de tu dirección.** En Supabase: *Authentication > URL Configuration*. En *Site URL* pon la dirección que te dio Vercel (ej. `https://gastos-hormiga.vercel.app`).
9. **Probar.** Abre la dirección en el celular, entra con tu correo, llena tu perfil y anota «café 2500».
10. **Instalar en el celular.** Android (Chrome): menú ⋮ > *Agregar a pantalla principal*. iPhone (Safari): botón Compartir > *Agregar a inicio*.

## Costos

- Supabase y Vercel: gratis para empezar.
- IA (Claude): pagas por uso desde tu saldo de Anthropic. Cada usuario tiene un límite de 60 consultas por hora para cuidar tu saldo.

## Notas

- El micrófono funciona en Chrome (Android y computador). En iPhone, usa el micrófono del teclado.
- Los correos de inicio de sesión de Supabase gratis tienen un límite por hora. Para muchos usuarios, configura un servicio de correo en *Authentication > SMTP*.
