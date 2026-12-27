# Política de Privacidad — CocinaPOS

**Última actualización:** diciembre de 2026

CocinaPOS es una aplicación de punto de venta (TPV), comandas, pantalla de cocina (KDS) y tablero de entregas diseñada con una arquitectura local-first para operar en el dispositivo sin depender de servidores en la nube.

## 1. Datos que almacena la aplicación

### 1.1 Operación principal del negocio (100 % local)
Todos los datos operativos del negocio —incluidos ventas, turnos, cortes y movimientos de caja, PINs del personal, clientes, pedidos abiertos, mesas, comandas, productos e impresoras— se almacenan **100 % de forma local en la base de datos SQLite de tu dispositivo**.

Cuando el usuario activa la sincronización multi-dispositivo, estos datos se sincronizan **únicamente dentro de la red Wi-Fi privada (LAN)** del negocio entre sus propios dispositivos (Caja, Mesero, Cocina y Pantalla de Entrega), sin pasar por servidores externos.

### 1.2 Menú en Línea opcional (publicación voluntaria)
CocinaPOS incluye una función **opcional** de Menú en Línea que permanece desactivada por defecto. **Solo si el propietario del negocio activa expresamente esta función con una clave de licencia y pulsa publicar**, la aplicación envía una instantánea del catálogo público del menú a infraestructura de **Cloudflare (Workers y R2)** con el único fin de alojar y mostrar la URL/código QR pública del menú digital.

Los datos incluidos en esa publicación voluntaria se limitan exclusivamente a información pública del menú del establecimiento:
- Nombre del negocio, horarios de atención y enlaces de contacto/redes sociales configurados (por ejemplo, WhatsApp o redes sociales).
- Categorías, productos, precios, modificadores y fotografías del menú (banner, logotipo, promociones, categorías o platillos).

**Nunca se envían a servidores externos** pedidos de clientes, pagos, reportes de ventas, cortes de caja, datos de clientes ni PINs del personal.

### 1.3 Analítica, rastreo y terceros
- **No utilizamos** analítica de terceros, SDKs de seguimiento ni redes publicitarias.
- **No vendemos ni compartimos** datos del negocio ni de los usuarios con terceros con fines comerciales o publicitarios.

## 2. Permisos del dispositivo y para qué se usan
- **Cámara (`CAMERA` / `NSCameraUsageDescription`):** se utiliza únicamente cuando el usuario decide escanear un código QR para enlazar dispositivos en la red local o tomar/elegir una fotografía para un producto, categoría, banner o logotipo. No se graba video; las imágenes permanecen locales salvo que el propietario publique expresamente el Menú en Línea opcional.
- **Red local y Wi-Fi (`INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `NSLocalNetworkUsageDescription`):** se usan para sincronizar pedidos y comandas entre los dispositivos del negocio dentro de su red Wi-Fi local, enviar trabajos a impresoras térmicas de red (TCP/LAN) y, únicamente cuando el propietario lo solicita de forma explícita, publicar el catálogo público del Menú en Línea opcional.
- **Bluetooth (`BLUETOOTH`, `BLUETOOTH_ADMIN`, `BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN`):** se utiliza únicamente para detectar, emparejar e imprimir en tiqueteras térmicas Bluetooth compatibles.

## 3. Eliminación de datos
Puedes eliminar cualquier dato local registrado (clientes, productos, mesas, pedidos, turnos o personal) desde la propia aplicación o borrando los datos / desinstalando la aplicación del dispositivo. Si activaste y publicaste el Menú en Línea opcional, puedes solicitar la eliminación del catálogo público publicado escribiendo al correo de soporte.

## 4. Menores de edad
CocinaPOS es una herramienta comercial de gestión para restaurantes y comercios, no dirigida a menores de 13 años.

## 5. Contacto
Para dudas sobre privacidad, eliminación de catálogos publicados o soporte técnico: **[tu-correo-de-soporte@tudominio.com]**

---

## Notas para Google Play Console (Seguridad de los datos / Data Safety)
- **Operación principal (POS / KDS / Caja):** Todos los datos operativos (ventas, turnos, movimientos de caja, PINs, clientes, pedidos abiertos e impresoras) permanecen **100 % en SQLite local** en el dispositivo (y opcionalmente solo en la red Wi-Fi LAN privada del negocio).
- **Menú en Línea opcional:** Desactivado por defecto. Solo si el propietario introduce una licencia y publica manualmente su menú, la instantánea pública del catálogo (nombre del local, horarios, enlaces de WhatsApp/redes, categorías, productos, modificadores y fotos del menú) se sube a **Cloudflare (Workers/R2)** únicamente para servir la URL/QR pública del menú. No se recopilan ni transfieren pedidos de clientes, pagos, PINs de empleados ni reportes de ventas.
- **Publicidad / SDKs de rastreo:** Ninguno. No hay analítica de terceros ni intercambio de datos con anunciantes.
- **Acción pendiente antes de publicar:** Reemplaza `[tu-correo-de-soporte@tudominio.com]` por tu correo oficial de soporte, hospeda este documento en una URL pública HTTPS (por ejemplo GitHub Pages o tu dominio) y colócala en **Play Console → Contenido de la aplicación → Política de privacidad**.
