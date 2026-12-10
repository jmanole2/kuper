# Tarjeta de lealtad · Apple Wallet + Google Wallet

Tarjeta de sellos digital: el cliente se registra, guarda la tarjeta en su Wallet y en cada visita el negocio escanea su QR para sumar un sello. Al llegar a cierto número de sellos se desbloquean premios que se canjean desde el mismo panel. La tarjeta se actualiza sola en el celular y avisa con una notificación.

| Página | Para quién | Qué hace |
|---|---|---|
| `/` | Clientes | Registro (nombre y celular) y lista de premios |
| `/tarjeta/<serie>?t=<token>` | Clientes | Botones *Agregar a Apple Wallet* / *Google Wallet* |
| `/panel` | Negocio (PIN) | Escanear QR o buscar por teléfono/código, +1 sello, canjear premios, deshacer, estadísticas del día |

Pon un QR impreso en caja que apunte a `https://<tu-dominio>/` para que los clientes se registren.

## Clientes

Cada cliente vive en `clients/<nombre>/` con su `config.json` y su carpeta `assets/`. Se elige con `CLIENT_DIR` en `.env` (por ejemplo `CLIENT_DIR=clients/camaney`). Sin `CLIENT_DIR` se usan `config.json` (o `config.example.json`) y `assets/` de la raíz.

- `clients/camaney/`: Los Juan Camaney. Las imágenes salen del diseño original (`diseno/CamaneyClienteFrecuente.ai`).

## Reglas del programa (`config.json`)

- `business`: nombre, sitio, teléfono, dirección y liga al aviso de privacidad (`privacyUrl`).
- `colors`: fondo, texto y etiquetas de la tarjeta (hex).
- `stampsPerCard`: sellos por tarjeta (1–12). Al completarla se reinicia en 0.
- `rewards`: premios por número de sellos. Se ganan al llegar exactamente a ese sello y quedan disponibles hasta canjearse.
- `oneStampPerDay`: máximo un sello por cliente al día, según `timezone` (por defecto `America/Mexico_City`).
- `stampCooldownMinutes`: tiempo mínimo entre sellos del mismo cliente (0 = sin espera).
- En ambos casos el panel avisa y deja forzar el sello si la cajera lo confirma.
- `undoWindowMinutes`: tiempo para deshacer un sello por error.
- `strip` (opcional): márgenes y tamaño de los sellos en la tira (`padX`, `padY`, `scale`).
- `uppercaseValues` (opcional): valores en mayúsculas ("3 SELLOS").
- `showLogoOnPages` (opcional): muestra `logo.png` en las páginas de registro y tarjeta; si existe `building.png` se muestra al pie del registro.

## Imágenes (`assets/`)

- `stamp.png`: el sello (cuadrado, fondo transparente, ≥ 600 px). El sello vacío se genera en gris; si quieres uno propio, agrega `stamp-empty.png`.
- `icon.png`: ícono cuadrado (≥ 600 px).
- `logo.png`: logo horizontal (≥ 480 × 150 px, fondo transparente).

### Qué no se puede igualar del diseño

Apple y Google arman la tarjeta con su propia plantilla:
- Los textos ("3 SELLOS", "0 PREMIOS") usan la letra del sistema; no aceptan tipografías propias. Sí se respetan los colores.
- El logo va arriba a la izquierda y mide como máximo 160 × 50 pt; no se puede centrar ni agrandar.
- No hay espacio para ilustraciones extra (por ejemplo, el edificio) y el QR siempre sale negro sobre blanco, centrado abajo.

`npm run assets` genera unas de ejemplo; reemplázalas por las del cliente.

## 1. Apple Wallet

Necesitas la cuenta de Apple Developer del cliente (99 USD/año).

1. En [developer.apple.com](https://developer.apple.com/account/resources/identifiers/list/passTypeId) → *Identifiers* → **+** → *Pass Type IDs*. Usa algo como `pass.mx.minegocio.lealtad`.
2. Genera la llave y la solicitud de certificado (sin Mac):

   ```bash
   mkdir -p certs
   openssl req -new -newkey rsa:2048 -nodes -keyout certs/signerKey.pem -out certs/pass.csr -subj "/emailAddress=correo@negocio.com/CN=Mi Negocio/C=MX"
   ```

3. Abre el Pass Type ID → *Create Certificate* → sube `certs/pass.csr` → descarga `pass.cer` a `certs/`.
4. Convierte el certificado y descarga el intermedio de Apple (WWDR G4):

   ```bash
   openssl x509 -inform der -in certs/pass.cer -out certs/signerCert.pem
   curl -o certs/wwdr.cer https://www.apple.com/certificateauthority/AppleWWDRCAG4.cer
   openssl x509 -inform der -in certs/wwdr.cer -out certs/wwdr.pem
   ```

5. En `.env` pon `APPLE_PASS_TYPE_ID` y `APPLE_TEAM_ID` (está en *Membership details*).

El certificado **vence cada año**: repite los pasos 3–4 con la misma llave y reinicia el servidor. Si vence, las tarjetas dejan de actualizarse.

## 2. Google Wallet

1. En [Google Pay & Wallet Console](https://pay.google.com/business/console) → *Google Wallet API* → crea la cuenta de emisor y copia el **Issuer ID** a `GOOGLE_ISSUER_ID`.
2. En [Google Cloud](https://console.cloud.google.com/): crea un proyecto, habilita **Google Wallet API**, crea una *cuenta de servicio* y descarga su llave JSON a `certs/google-service-account.json`.
3. En la Pay & Wallet Console → *Usuarios* → invita el correo de la cuenta de servicio con acceso de **Desarrollador**.
4. Con el servidor ya publicado en HTTPS (el logo se sirve desde ahí), crea la plantilla de la tarjeta:

   ```bash
   npm run google:class
   ```

5. Prueba con tu cuenta de Google. Para que cualquier cliente pueda guardarla, en la consola pide **acceso de publicación** (Google lo revisa en unos días).

## 3. Publicar

Requiere un servidor con Docker y un dominio apuntando a él. Apple exige HTTPS para actualizar tarjetas.

```bash
cp .env.example .env            # llena todo
docker compose up -d --build
```

Caddy obtiene el certificado HTTPS automáticamente. Revisa `https://<dominio>/health`: debe decir `"apple": true, "google": true`.

Sin Docker: `npm ci --omit=dev && npm start` detrás de cualquier proxy con HTTPS.

**Respaldo**: todo vive en `data/lealtad.db` (SQLite). Respáldalo a diario:

```bash
sqlite3 data/lealtad.db ".backup 'respaldo-$(date +%F).db'"
```

## Desarrollo

```bash
npm install
cp .env.example .env   # basta con STAFF_PIN y SESSION_SECRET; sin certificados se desactivan los Wallets
npm run dev            # http://localhost:3000
npm test
```

## Cómo funciona por dentro

- **Apple**: el pase (`storeCard`) se firma con `passkit-generator`. La tira de sellos es una imagen que se genera según los sellos del cliente. El servidor implementa el [web service de PassKit](https://developer.apple.com/documentation/walletpasses/adding-a-web-service-to-update-passes) (`/apple/v1/...`) y avisa a cada iPhone por APNs cuando la tarjeta cambia; el campo *Última actividad* tiene `changeMessage`, por eso iOS muestra la notificación.
- **Google**: la liga *Agregar a Google Wallet* es un JWT firmado con la cuenta de servicio. En cada cambio se actualiza el objeto por API; al ganar un premio se manda además un mensaje con notificación.
- El QR contiene la serie de la tarjeta (aleatoria). Bajo el QR aparece un código de 6 caracteres que también sirve para buscar al cliente en el panel.
