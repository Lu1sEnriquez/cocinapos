# Política de Privacidad — CocinaPOS

**Última actualización:** diciembre de 2026

CocinaPOS es una aplicación de punto de venta (TPV), comandas y pantalla de cocina (KDS) diseñada para operar de forma local y sin depender de servidores en la nube.

## 1. Datos que almacena la aplicación
Todos los datos operativos del negocio (productos, categorías, precios, mesas, pedidos, clientes opcionales, cortes de caja, personal, PINs e impresoras) se almacenan **localmente en la base de datos SQLite de tu propio dispositivo**.

En esta versión (v1):
- **No enviamos** tus ventas, clientes ni catálogo a servidores externos.
- **No usamos** analítica de terceros, rastreadores ni publicidad.
- **No vendemos ni compartimos** información con terceros.

## 2. Permisos del dispositivo y para qué se usan
- **Cámara (`CAMERA` / `NSCameraUsageDescription`):** se utiliza únicamente cuando el usuario decide escanear un código QR para enlazar dispositivos en la red local o tomar/elegir una fotografía para un producto, categoría o logotipo de ticket. No se graba video ni se sube contenido a internet.
- **Red local y Wi-Fi (`INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `NSLocalNetworkUsageDescription`):** se usan exclusivamente para sincronizar pedidos y comandas entre tus propios dispositivos (Caja, Mesero, Cocina y Pantalla de Entrega) dentro de la misma red Wi-Fi del negocio y enviar trabajos a impresoras térmicas de red (TCP/LAN).
- **Bluetooth (`BLUETOOTH`, `BLUETOOTH_ADMIN`, `BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN`):** se utiliza únicamente para detectar, emparejar e imprimir en tiqueteras térmicas Bluetooth compatibles.

## 3. Eliminación de datos
Puedes eliminar cualquier dato registrado (clientes, productos, mesas, pedidos o personal) desde la propia aplicación o borrando los datos / desinstalando la aplicación del dispositivo.

## 4. Menores de edad
CocinaPOS es una herramienta comercial de gestión para restaurantes y comercios, no dirigida a menores de 13 años.

## 5. Contacto
Para dudas sobre privacidad o soporte: **[REEMPLAZAR CON TU CORREO DE SOPORTE]**

---

## Notas para Google Play Console (Seguridad de los datos / Data Safety)
- **Recopilación de datos:** No se recopilan ni transfieren datos fuera del dispositivo del usuario.
- **Almacenamiento local:** Todos los datos permanecen en SQLite local (y en la red Wi-Fi privada del negocio cuando el usuario activa la sincronización LAN).
- **Publicidad / SDKs de rastreo:** Ninguno.
- **Acción pendiente antes de publicar:** Hospeda este documento en una URL pública HTTPS (por ejemplo GitHub Pages, Notion público o tu dominio) y colócala en **Play Console → Contenido de la aplicación → Política de privacidad**.
