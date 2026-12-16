# VoyBus

Aplicación móvil para consultar el transporte público de Antofagasta: líneas, recorridos y paraderos, con cuentas de pasajero, favoritos, preferencias e historial de viajes.

Proyecto de la asignatura **Desarrollo de Soluciones Móviles** (2026-20).
Integrantes: Daniel Díaz Vargas y Baltazar Rodríguez Tapia.

## Tecnologías

| Parte | Tecnología |
|---|---|
| App móvil (`Frontend/`) | React Native con Expo SDK 58, expo-router, react-native-maps |
| API (`Backend/`) | Node.js con Express 5 (JavaScript) |
| Base de datos | SQLite con Sequelize |

## Requisitos

- **Node.js 20 o superior** (probado con Node 24).
- **Expo Go** en el teléfono ([Android](https://play.google.com/store/apps/details?id=host.exp.exponent) o [iOS](https://apps.apple.com/app/expo-go/id982107779)).
- El PC y el teléfono conectados a **la misma red Wi-Fi**.

## Puesta en marcha

### 1. Backend

```bash
cd Backend
npm install
cp .env.example .env    # en Windows (PowerShell): copy .env.example .env
npm run seed
npm run dev
```

- Completa al menos `JWT_SECRET` en `.env`. Las demás variables están explicadas en [`Backend/.env.example`](Backend/.env.example).
- `npm run seed` carga los datos iniciales. Se puede ejecutar varias veces sin duplicar datos.
- `npm run dev` inicia la API en `http://localhost:3000` y se reinicia sola al guardar cambios. `npm start` la inicia sin reinicio automático.
- Las tablas se crean o actualizan solas al iniciar el servidor, sin perder datos.
- Si Windows pregunta si Node.js puede usar la red, permite **redes privadas**: sin eso el teléfono no llega a la API.

### 2. App móvil

```bash
cd Frontend
npm install
npx expo start
```

Escanea el código QR con **Expo Go** (Android) o con la **cámara** (iPhone).

La app usa automáticamente la IP del PC que ejecuta `npx expo start`, con el puerto 3000, así que no hay que configurar nada si todo está en la misma red. Para usar otra dirección (otro equipo, un túnel o el emulador de Android), copia `Frontend/.env.example` como `Frontend/.env` y completa `EXPO_PUBLIC_API_URL`.

Si algo no se actualiza después de cambiar archivos de configuración o el logo, reinicia limpiando la caché:

```bash
npx expo start -c
```

## Datos iniciales y cuentas demo

`npm run seed` crea:

- 4 líneas: 101, 102, 103 (suspendida) y 104 (desactivada, no aparece en la app).
- 11 paraderos: PA001 a PA010, más PA011 (desactivado).
- 6 recorridos (ida y regreso de cada línea) con sus horarios, 10 vehículos y 10 viajes activos con posición, cada uno con su propio conductor.
- Tres turnos para el conductor demo con el vehículo BUS002: uno de ayer ya finalizado (inicio atrasado, término anticipado, un viaje no realizado y una incidencia), uno vigente y ya iniciado (comienza unos 45 minutos antes de ejecutar el seed, con cuatro viajes de la línea 102, el primero en curso) y otro para el día siguiente a las 07:00.
- Margen de tolerancia para atrasos: 5 minutos.
- Cuentas demo:

| Cuenta | Correo | Contraseña | Rol |
|---|---|---|---|
| Pasajero | `pasajero@voybus.cl` | `Demo123!` | Pasajero, con 6 viajes en su historial |
| Conductor | `conductor@voybus.cl` | `Demo123!` | Conductor de BUS002, con turnos asignados |
| Administrador | `administrador@voybus.cl` | `Demo123!` | Administrador, con acceso a la pestaña *Panel* |

Los otros nueve vehículos en circulación los conducen `conductor01@voybus.cl` y `conductor03@voybus.cl` a `conductor10@voybus.cl`, con la misma contraseña. No aparecen en el login de la app. Cada conductor tiene su identificador (ADM-02): `CON-002` el conductor demo y `CON-001`, `CON-003` a `CON-010` los de la flota, según el número de su correo. Si la base se creó antes, `npm run seed` se los asigna sin modificar lo demás.

La contraseña de las cuentas demo se puede cambiar con `SEED_DEMO_PASSWORD` en `Backend/.env` (antes de ejecutar el seed). Si la contraseña tiene `#`, escríbela entre comillas (`SEED_DEMO_PASSWORD="Clave#123"`): sin comillas, en un `.env` el `#` inicia un comentario y la clave queda cortada. Las cuentas demo ya están verificadas.

En modo desarrollo, la pantalla de inicio de sesión muestra las cuentas demo del pasajero, del conductor y del administrador con un botón *Usar*. La app las pide al backend (`GET /api/auth/demo-accounts`, que no existe en producción), así que siempre usa la contraseña de `SEED_DEMO_PASSWORD`. Si una cuenta demo cambió de contraseña, deja de ofrecerse. Si la base se creó antes de que existiera la cuenta del administrador, `npm run seed` la agrega sin borrar lo demás.

## Verificación de cuentas, dos pasos y Google

- **Verificar el correo o el teléfono:** las cuentas nuevas quedan pendientes hasta ingresar el código de 6 dígitos que se envía al registrarse (vence en 15 minutos; se puede reenviar cada 60 segundos). Si no hay SMTP configurado, **el código aparece en la consola del backend**. Los SMS son simulados: el mensaje también aparece en la consola. Para enviar SMS reales hay que conectar un proveedor en `Backend/src/services/sms.services.js`.
- **Verificación en dos pasos:** en *Perfil → Seguridad → Activar* se muestra un código QR y la clave para agregar VoyBus a una aplicación autenticadora (Google Authenticator, Microsoft Authenticator u otra). Desde ese momento, el inicio de sesión pide también el código de la aplicación.
- **Google:** el backend ya permite iniciar sesión o crear una cuenta con Google (`POST /api/auth/google`, que recibe el ID token de Google Sign-In). Para usarlo hay que crear las credenciales OAuth en Google Cloud y ponerlas en `GOOGLE_CLIENT_IDS`. El botón en la app queda pendiente: Google Sign-In no funciona en Expo Go y requiere una build de desarrollo.

## Cómo probar la app

1. **Sin iniciar sesión:** en *Líneas*, busca "portada" o "101" y abre una línea. Cambia entre Ida y Regreso: se actualizan el mapa, los paraderos y los horarios. En *Paraderos*, mueve el mapa para cargar los de la zona, o busca "colon" en *Buscar*. En *Vehículos*, elige una línea y toca un vehículo para ver su recorrido, sentido y última ubicación; el mapa se actualiza solo cada pocos segundos.
2. **Registro:** en *Perfil*, toca *Crear una cuenta*. La contraseña debe tener entre 8 y 15 caracteres, con mayúscula, minúscula, número y símbolo. Después ingresa el código de verificación (sin SMTP, búscalo en la consola del backend). Si intentas entrar antes de verificar, la app ofrece *Verificar ahora*.
3. **Inicio de sesión:** entra con la cuenta del pasajero demo.
4. **Favoritos:** toca el corazón en una línea o un paradero. Aparecen en la pestaña *Favoritos* y en *Inicio*.
5. **Historial:** en *Perfil → Historial de viajes*, filtra por período o línea y abre un viaje.
6. **Perfil:** cambia el nombre o el alias, elige una foto (se ve una vista previa antes de guardarla) e intenta salir sin guardar.
7. **Preferencias:** elige el tema *Oscuro*: la app cambia al instante y la elección queda guardada en la cuenta.
8. **Seguridad:** cambia la contraseña (las demás sesiones de la cuenta se cierran) o activa la verificación en dos pasos y vuelve a iniciar sesión.
9. **Recuperar contraseña:** sin SMTP configurado no llega el correo. Con SMTP, abre el enlace del correo o pega el enlace o el código en la app.
10. **Vincularse a un vehículo (VIA-01):** en *Inicio*, toca *Vincúlate a tu vehículo*. En *Ingresar código*, escribe `BUS003` y toca *Buscar vehículo*: la app muestra el vehículo, la línea y el sentido para que confirmes. Un código que no existe o un vehículo sin viaje en curso muestran el motivo sin vincularte. Ya vinculado, *Mi viaje* muestra el vehículo y su última ubicación, e *Inicio* lleva directo a él; para cambiar de vehículo primero hay que terminar la vinculación. Funciona también sin iniciar sesión (como invitado, la vinculación queda guardada en el teléfono). Si el conductor finaliza el viaje, *Mi viaje* lo informa en pocos segundos. Para probar el escáner, muestra en otra pantalla un código QR que contenga solo el texto `BUS003` y apúntalo desde *Escanear QR*; también se acepta el enlace `voybus://viaje/vincular?codigo=BUS003`, que abre la app en esta pantalla (en una build instalada, no en Expo Go).
11. **Solicitar una parada (VIA-02):** vinculado a `BUS003`, en *Mi viaje* toca *Elegir mi paradero*. La lista muestra, en el orden del recorrido, solo los paraderos que el bus aún no pasa, con su nombre y código. Elige uno y toca *Solicitar parada*: la app confirma el envío y *Mi viaje* muestra tu parada con su estado (*Enviada*, o *Próxima* si es el siguiente paradero). Con *Cambiar* eliges otro paradero y la solicitud anterior se reemplaza; con *Cancelar* el conductor deja de verla. Con la cuenta del pasajero demo, la parada en La Portada ya aparece solicitada.
12. **Seguimiento de la solicitud (VIA-03):** con una parada solicitada, *Mi viaje* se actualiza solo cada pocos segundos. Muestra el estado del aviso (*Enviada*, *Próxima* o *Cerrada*), cuántos paraderos faltan, la distancia del vehículo a tu paradero y el próximo paradero. Al cerrarse, muestra el motivo: el vehículo superó el paradero, el viaje finalizó o cancelaste la solicitud. La app nunca marca el aviso como atendido. Si el vehículo deja de informar su ubicación por más de 30 segundos, aparece *Información atrasada*; sin conexión, la app conserva el último estado conocido con su hora. Los viajes del seed tienen una ubicación de hace unos minutos, así que el aviso de información atrasada aparece hasta que el conductor comparta su ubicación desde su viaje (paso 13).
13. **Avisos del pasajero (NTF-01):** la campana de *Inicio* (y de *Mi viaje*) muestra cuántos avisos hay sin leer. Con la cuenta del pasajero demo, guarda como favorita la línea 103 (suspendida): en menos de un minuto llega el aviso *Línea favorita suspendida*. Con el viaje en curso, cuando tu paradero pasa a ser el siguiente, si el conductor informa una incidencia del recorrido o si el viaje termina antes de tu destino, la app muestra un aviso breve y lo agrega a *Avisos*. Al tocar un aviso se marca como leído y se abre el viaje (si sigue en curso) o la línea. Los invitados reciben avisos de su viaje desde que se vinculan; los de líneas favoritas requieren una cuenta. Qué avisos recibir se elige en *Perfil → Preferencias*.
14. **Conductor (VEH-01):** con la cuenta del conductor no aparecen Favoritos ni Historial, y se agrega la pestaña *Turno* con el vehículo, el horario y los viajes del turno vigente. El primer viaje ya está en curso: ábrelo desde *Inicio* o *Turno* para ver el mapa, el próximo paradero y el estado de la ubicación. Al moverte, el avance se actualiza. Finaliza el viaje e inicia el siguiente con *Iniciar viaje*: la app pide el permiso de ubicación y, si se niega, explica que hay que habilitarlo.
15. **Alertas de parada (VEH-02):** con el viaje del conductor abierto, la tarjeta *Paradas solicitadas* muestra La Portada con la solicitud del pasajero demo. Desde otro dispositivo o navegador, vincúlate a BUS002 como invitado y solicita una parada: en pocos segundos el teléfono del conductor suena, vibra y muestra un aviso con el paradero, que se oculta solo. Si el conductor está en otra pantalla, recibe un aviso breve. Una nueva solicitud para el mismo paradero aumenta su contador, y los paraderos superados salen de la lista.
16. **Turnos, vehículo e incidencias (VEH-03):** en *Turno → Acciones del turno*, informa una incidencia del vehículo y marca que quedó fuera de servicio: la pestaña avisa que no se pueden iniciar viajes nuevos. Finaliza el viaje en curso y termina el turno informando el estado en que entregas el vehículo; como termina antes de lo planificado, la app abre el detalle para justificarlo. En *Mis turnos → Anteriores*, el turno de ayer muestra el inicio con atraso, el término anticipado, cada viaje frente a su horario y la incidencia del turno. El turno del día siguiente se puede iniciar desde una hora antes de su inicio, informando el estado en que recibes el vehículo.
17. **Avisos del conductor (NTF-02):** con la cuenta del conductor demo, la campana de *Turno* (y de *Inicio* y del viaje en curso) muestra los avisos sin leer. Desde el administrador, asígnale un turno, cambia su horario o vehículo, elimínalo o cambia el estado de su vehículo: en menos de un minuto la app muestra un aviso breve, y en *Avisos* el cambio indica qué información se modificó. También avisa cuando un turno comienza dentro de 30 minutos, cuando otro conductor informa una incidencia en su recorrido y cuando no se recibe su ubicación durante el viaje (sin repetir el aviso mientras el problema continúa). Al tocar un aviso se abre el turno, el viaje en curso o la lista de turnos si el turno ya no le pertenece.
18. **Conductores y vehículos (ADM-02):** con la cuenta del administrador aparece la pestaña *Panel*, con la cantidad de conductores, vehículos e incidencias abiertas. En *Conductores*, registra uno con el identificador `CON-002`: la app indica que ya existe. Cámbialo, guárdalo y edita sus datos; deshabilítalo y vuelve a habilitarlo. El conductor demo no se puede deshabilitar mientras tiene un turno en curso. En *Vehículos*, registra uno con la patente `EF-GH 34` (se guarda como `EFGH34` y ya existe). Desde el detalle de un vehículo, *Cambiar estado* pide el nuevo estado y el motivo, y el cambio aparece en *Últimos cambios de estado* y en *Ver historial completo* con su fecha, responsable y motivo. En *Observaciones e incidencias*, marca como resuelta la incidencia abierta de BUS002 o vuelve a abrirla, y revisa las observaciones que dejan los conductores al iniciar o terminar un turno.
19. **Turnos y asignaciones (ADM-03):** en *Panel → Turnos y asignaciones*, la lista muestra los turnos de cada día con su conductor, vehículo y cumplimiento; cambia de día con las flechas. Abre el turno de ayer para ver el inicio con atraso, el término anticipado, cada viaje frente a su horario y las justificaciones del conductor. Crea un turno para mañana con el conductor demo en un horario que se cruce con el turno que ya tiene ese día: la app lo indica en el campo del conductor (lo mismo ocurre con un vehículo ocupado). Elige otro conductor y agrega viajes con su línea, sentido y horario; al guardar se ordenan por hora de inicio. Si la hora de término es menor que la de inicio, el turno termina al día siguiente. Los vehículos en mantenimiento o fuera de servicio aparecen en la lista, pero no se pueden elegir. Modifica o elimina el turno mientras no haya comenzado: el conductor recibe un aviso en cada caso. En *Margen de tolerancia*, cambia los minutos con que un inicio o término se considera a tiempo; el cumplimiento de todos los turnos se recalcula.
20. **Monitoreo de la operación (ADM-04):** en *Panel → Monitoreo de la operación*, el resumen muestra los vehículos en circulación, los que tienen la ubicación atrasada, los turnos en curso y sin iniciar, las incidencias abiertas y las paradas solicitadas; todo se actualiza solo cada 10 segundos. El mapa muestra los vehículos con el color de su línea, o en amarillo si su ubicación lleva más de 30 segundos sin actualizarse (con los datos de ejemplo todos aparecen así hasta que un conductor envía su ubicación). Filtra por línea o por ubicación atrasada, y toca un vehículo en el mapa o en la lista para ver su recorrido, avance, paradas solicitadas, conductor, turno e incidencias. Al finalizar el viaje, el vehículo deja de aparecer en el monitoreo. Un turno que no se inicia pasada la tolerancia aparece en *Turnos sin iniciar* y abre su detalle.
21. **Líneas, recorridos y paraderos (ADM-01):** en *Panel → Paraderos*, crea un paradero con su código, nombre y ubicación (toca el mapa, usa la ubicación del teléfono o escribe las coordenadas). En *Panel → Líneas y recorridos*, crea una línea con su código, nombre, color y estado del servicio, y luego agrega su recorrido de ida y el de regreso. En cada recorrido, elige y ordena los paraderos (el primero es el inicio y el último, el término) y define sus horarios por días. Los códigos de líneas y paraderos no se pueden repetir, y un paradero, recorrido o línea desactivado no se puede usar en nuevas asignaciones. Los paraderos y el sentido de un recorrido con viajes en curso no se pueden cambiar hasta que terminen (con los datos de ejemplo, el recorrido *Mercado - La Portada* de la línea 102 tiene viajes en curso). Los cambios se ven de inmediato en *Líneas*: una línea suspendida aparece con su aviso, y una fuera de servicio deja de aparecer.
22. **Avisos del administrador (NTF-03):** con la cuenta del administrador, la campana del *Panel* y el acceso *Operación → Avisos* muestran los avisos sin leer. Con los datos de ejemplo aparecen los viajes que no actualizan su ubicación (todos, hasta que un conductor envía su ubicación) y la incidencia informada por el conductor demo; marcar un vehículo como fuera de servicio, o informar una incidencia con la cuenta del conductor, genera un aviso nuevo, que llega solo en menos de 30 segundos. Cada aviso indica el motivo, la fecha y hora, y el conductor o vehículo relacionado; al tocarlo se abre el turno, el vehículo o su monitoreo. Marcar un aviso como leído no resuelve la incidencia ni cambia el estado del vehículo o del turno, y los avisos *Vigente* dejan de estarlo cuando la situación termina.
23. **Cerrar sesión:** en *Perfil → Cerrar sesión*, confirma: la app vuelve a la pantalla de inicio de sesión y no permite volver atrás a la cuenta.

## API del viaje del pasajero

Las rutas de `/api/trips` no requieren sesión: el pasajero con cuenta envía su token (`Authorization: Bearer <token>`) y el invitado envía el `guestToken` que recibe al vincularse (en el cuerpo o como parámetro `?guestToken=`). Las cuentas de conductor y administrador no pueden vincularse.

### Vinculación con un vehículo (VIA-01)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/trips/vehicles/:code` | Vehículo, línea y sentido del viaje en curso, para confirmar antes de vincularse. 404 si el código no existe y 409 si el vehículo no tiene un viaje activo. |
| POST | `/api/trips/links` | Vincularse: `{ "code": "BUS003", "method": "qr" \| "manual" }`. Devuelve la vinculación y, para invitados, el `guestToken`. |
| GET | `/api/trips/links/active` | Vinculación activa, o `null` si no hay o si el viaje del vehículo terminó. |
| DELETE | `/api/trips/links/active` | Terminar la vinculación. |

### Selección de destino y solicitud de parada (VIA-02)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/trips/links/active/destinations` | Paraderos que el vehículo aún no supera, en el orden del recorrido, y la solicitud pendiente (`currentRequest`). |
| GET | `/api/trips/links/active/stop-requests` | Solicitud pendiente con su estado, o `null`. |
| POST | `/api/trips/links/active/stop-requests` | Solicitar parada: `{ "stopId": 5 }`. Si ya había una pendiente para otro paradero, la reemplaza. 409 si el vehículo ya superó el paradero. |
| DELETE | `/api/trips/links/active/stop-requests` | Cancelar la solicitud pendiente. |

### Seguimiento de la solicitud (VIA-03)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/trips/links/active/tracking` | Última solicitud con su estado y motivo de cierre, paradero solicitado, próximo paradero, avance del recorrido (paraderos hasta el destino y distancia) y hora de la última ubicación del vehículo. La app lo consulta cada 10 segundos. |

## Avisos del pasajero (NTF-01)

Los avisos se generan al consultarlos, así que la app pregunta cada 30 segundos cuántos hay sin leer. El pasajero con cuenta envía su token y el invitado su `guestToken` como parámetro `?guestToken=`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/notifications` | Avisos del más reciente al más antiguo (`?unread=true`, `page`, `limit`), con la cantidad sin leer. |
| GET | `/api/notifications/unread-count` | Cantidad de avisos sin leer. |
| PATCH | `/api/notifications/:id/read` | Marcar un aviso como leído. |
| PATCH | `/api/notifications/read-all` | Marcar todos como leídos. |

## Avisos del conductor (NTF-02)

Mismas operaciones que los avisos del pasajero, con la sesión del conductor.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/driver/notifications` | Avisos del más reciente al más antiguo (`?unread=true`, `page`, `limit`), con la cantidad sin leer. |
| GET | `/api/driver/notifications/unread-count` | Cantidad de avisos sin leer. |
| PATCH | `/api/driver/notifications/:id/read` | Marcar un aviso como leído. |
| PATCH | `/api/driver/notifications/read-all` | Marcar todos como leídos. |

## Avisos del administrador (NTF-03)

Mismas operaciones, con la sesión de un administrador. Todos los administradores comparten los mismos avisos.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/admin/notifications` | Avisos del más reciente al más antiguo (`?unread=true`, `page`, `limit`), con la cantidad sin leer. |
| GET | `/api/admin/notifications/unread-count` | Cantidad de avisos sin leer. |
| PATCH | `/api/admin/notifications/:id/read` | Marcar un aviso como leído. |
| PATCH | `/api/admin/notifications/read-all` | Marcar todos como leídos. |

- Tipos: `shift_not_started` (turno no iniciado pasada la tolerancia), `new_incident` (incidencia informada en las últimas 48 horas), `vehicle_out_of_service` y `trip_location_stale` (viaje en curso sin ubicación reciente, informado como problema de actualización).
- `reference` incluye el conductor (`driver`) y el vehículo (`vehicle`) relacionados, y el turno, la incidencia o el viaje según el tipo.
- Una misma situación pendiente no genera avisos duplicados: queda con `ongoing: true` mientras dure y pasa a `false` cuando termina. Marcar un aviso como leído no modifica la incidencia, el vehículo ni el turno.

## API del conductor

En la app, el viaje y la ubicación GPS (VEH-01) se usan desde la pestaña *Turno*. Mientras hay un viaje en curso, la app lee la ubicación del teléfono cada 5 segundos, la envía al backend y mantiene la pantalla encendida. La ubicación se comparte solo con la app abierta: si pasa a segundo plano, el vehículo queda con su última posición, marcada como atrasada. Sin conexión, las ubicaciones se guardan y se envían juntas al recuperarla. Las alertas de parada (VEH-02) aparecen en la pantalla del viaje, y el inicio y término del turno, las justificaciones y las incidencias (VEH-03) se manejan desde la misma pestaña y desde *Perfil → Mis turnos* e *Incidencias*. La API también se puede probar con Postman o una herramienta similar. Todas las rutas requieren la sesión de una cuenta de conductor (`Authorization: Bearer <token>`, obtenido con `POST /api/auth/login`).

### Viaje y ubicación GPS (VEH-01)

| Método | Ruta | Para qué |
|---|---|---|
| GET | `/api/driver/assignment` | Turno vigente: vehículo, horario y viajes planificados con su estado |
| GET | `/api/driver/trips/current` | Viaje en curso: recorrido, avance, paraderos y última ubicación |
| POST | `/api/driver/trips` | Inicia un viaje planificado: `{ shiftTripId, latitude, longitude, accuracy?, recordedAt? }` |
| POST | `/api/driver/trips/:id/locations` | Envía la ubicación: `{ locations: [{ latitude, longitude, accuracy?, recordedAt? }] }` |
| POST | `/api/driver/trips/:id/finish` | Finaliza el viaje y deja de aceptar ubicaciones |

- Los viajes solo se inician con el turno ya iniciado (VEH-03). Un conductor no puede tener dos viajes en curso, ni iniciar viajes con un vehículo fuera de servicio o en mantenimiento, de una línea suspendida o desactivada, o fuera del horario del turno (desde una hora antes de su inicio hasta una hora después de su término).
- Iniciar un viaje exige la ubicación del teléfono. Las ubicaciones con un margen de error mayor a 100 m, anteriores a la última registrada o enviadas con menos de 2 segundos de diferencia se descartan e informan en `ignored`.
- Tras un corte de conexión, la app puede enviar en un solo pedido las ubicaciones acumuladas (hasta 50), cada una con su `recordedAt`.
- Si no llegan ubicaciones durante 30 segundos, la respuesta marca la última como atrasada (`location.isStale`), conservando su hora.
- Un paradero se considera superado cuando el vehículo está más cerca de un paradero posterior. El avance se guarda y no retrocede, y con cada ubicación se actualizan las solicitudes de parada de los pasajeros (*Próxima* o *Cerrada*).
- Al finalizar el viaje se cierran las vinculaciones de los pasajeros y sus solicitudes pendientes, y el vehículo deja de aparecer en el mapa.

**Prueba rápida:** con la cuenta del conductor demo, consulta `/api/driver/trips/current` (viaje de BUS002 en curso, con la solicitud del pasajero demo para La Portada). Envía ubicaciones de los paraderos del recorrido (por ejemplo PA003 `-23.6334, -70.3921` y luego PA010 `-23.5000, -70.4250`): al acercarse a La Portada, la solicitud del pasajero pasa a *Próxima*. Finaliza el viaje e inicia el siguiente con el `id` de `nextPlannedTripId` de `/api/driver/assignment`.

### Alertas de parada (VEH-02)

| Método | Ruta | Para qué |
|---|---|---|
| GET | `/api/driver/trips/current/stop-alerts?after=<cursor>` | Paradas solicitadas del viaje en curso y las que llegaron desde la consulta anterior |

- La app consulta esta ruta cada pocos segundos (`pollAfterSeconds`, 4 por defecto) y envía en `after` el `cursor` de la respuesta anterior. El cursor queda guardado en el teléfono, así que al reabrir la app no se repiten alertas ya avisadas. La consulta se hace con la app abierta; al volver a ella se consulta de inmediato.
- `pending` trae los paraderos con solicitudes, ordenados según el recorrido, con la cantidad de solicitudes de cada uno y cuál es el próximo. Los paraderos que el vehículo ya superó no aparecen.
- `newAlerts` trae solo los paraderos que recibieron solicitudes desde el cursor: son los que deben mostrar el aviso visual y sonoro. Una nueva solicitud para un paradero que ya estaba en la lista aumenta su contador en vez de crear otra alerta.
- Sin `after` (por ejemplo, al abrir la app) se entrega la lista completa sin marcar nada como nuevo. Al recuperar la conexión, con el último cursor guardado, solo se informan las solicitudes que llegaron durante el corte y que siguen pendientes.

**Prueba rápida:** consulta las alertas del conductor demo sin `after`: aparece La Portada con 1 solicitud (la del pasajero demo). Sin iniciar sesión, vincúlate a BUS002 (`POST /api/trips/links` con `{ "code": "BUS002" }`) y solicita una parada con el `guestToken` recibido. Vuelve a consultar las alertas con el `cursor` anterior: el paradero aparece en `newAlerts`.

### Turnos, estado del vehículo e incidencias (VEH-03)

| Método | Ruta | Para qué |
|---|---|---|
| GET | `/api/driver/shifts?scope=upcoming\|past` | Turnos próximos (incluido el que está en curso) o anteriores, con su cumplimiento |
| GET | `/api/driver/shifts/:id` | Detalle: viajes planificados y reales, cumplimiento, incidencias y bitácora del vehículo |
| POST | `/api/driver/shifts/:id/start` | Inicia el turno: `{ vehicleStatus, notes? }`, estado en que recibe el vehículo |
| POST | `/api/driver/shifts/:id/finish` | Termina el turno: `{ vehicleStatus, notes? }`, estado en que entrega el vehículo |
| POST | `/api/driver/shifts/:id/justification` | Justifica un inicio con atraso o un término anticipado: `{ type: "start" \| "end", text }` |
| POST | `/api/driver/incidents` | Registra una incidencia durante el turno: `{ category: "vehicle" \| "route", description, vehicleStatus? }` |
| GET | `/api/driver/incidents` | Incidencias informadas por el conductor |

- `vehicleStatus` puede ser `operational`, `operational_with_notes` u `out_of_service`. Salvo `operational`, hay que describir el problema en `notes`. El estado *en mantenimiento* solo lo asigna el administrador, y con él no se puede iniciar el turno.
- Cada informe del estado del vehículo (al iniciar o terminar el turno, o junto con una incidencia) actualiza el vehículo y queda en su bitácora con la fecha, el conductor y las observaciones. Un vehículo fuera de servicio no puede iniciar viajes.
- El cumplimiento compara los horarios planificados con los reales usando el margen de tolerancia (5 minutos): inicio a tiempo, con atraso o no iniciado; término a tiempo, anticipado o posterior; y para cada viaje, si comenzó a tiempo, con atraso o no se realizó.
- Las justificaciones se guardan aparte: las horas planificadas y reales nunca se modifican. Terminar un viaje no termina el turno, y el turno no se puede terminar con un viaje en curso.
- Las incidencias quedan abiertas para que el administrador las revise.

**Prueba rápida:** consulta `/api/driver/shifts?scope=past`: el turno de ayer muestra un inicio con 12 minutos de atraso y un término anticipado. Justifícalos con `POST /api/driver/shifts/:id/justification`. En el turno vigente, registra una incidencia del vehículo con `vehicleStatus: "out_of_service"`, finaliza el viaje en curso e intenta iniciar el siguiente: no se puede, porque el vehículo está fuera de servicio. Termina el turno informando el estado en que entregas el vehículo.

## API del administrador

Todas las rutas de `/api/admin` requieren la sesión de un administrador.

### Conductores y vehículos (ADM-02)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/admin/drivers` | Conductores (`search`, `status=pending\|active\|disabled`, `page`, `limit`), con sus incidencias abiertas |
| POST | `/api/admin/drivers` | Registra un conductor: `{ name, driverCode, email?, phone?, password }` (al menos un contacto) |
| GET | `/api/admin/drivers/:id` | Detalle: turno y viaje en curso e incidencias recientes |
| PATCH | `/api/admin/drivers/:id` | Edita nombre, identificador o contacto (`""` borra el correo o el teléfono) |
| POST | `/api/admin/drivers/:id/enable` · `/disable` | Habilita o deshabilita la cuenta; al deshabilitarla se cierran sus sesiones |
| GET | `/api/admin/vehicles` | Vehículos (`search`, `status`, `enabled=true\|false`), indicando si están en viaje |
| POST | `/api/admin/vehicles` | Registra un vehículo: `{ code, plate, capacity }` |
| GET | `/api/admin/vehicles/:id` | Detalle: viaje en curso, incidencias abiertas y últimos cambios de estado |
| PATCH | `/api/admin/vehicles/:id` | Edita identificador, patente o capacidad |
| POST | `/api/admin/vehicles/:id/enable` · `/disable` | Habilita o deshabilita el vehículo |
| PUT | `/api/admin/vehicles/:id/status` | Cambia el estado operativo: `{ status, reason }` |
| GET | `/api/admin/vehicles/:id/status-history` | Historial de estados (`source=shift_start\|shift_end\|incident\|admin`, `page`, `limit`) |
| GET | `/api/admin/observations` | Observaciones de los conductores sobre los vehículos (`vehicleId`, `driverId`) |
| GET | `/api/admin/incidents` | Incidencias (`vehicleId`, `driverId`, `category=vehicle\|route`, `status=open\|resolved`) |
| PATCH | `/api/admin/incidents/:id` | Marca una incidencia como resuelta o la vuelve a abrir: `{ status }` |

- No se repiten el identificador ni el contacto de un conductor, ni el identificador ni la patente de un vehículo; el error 409 indica el campo en `field`.
- `status` del vehículo puede ser `operational`, `operational_with_notes`, `maintenance` u `out_of_service`. Cada cambio queda en el historial con la fecha, el responsable y el motivo (de 5 a 500 caracteres), y avisa al conductor asignado.
- No se puede deshabilitar un conductor ni un vehículo con un turno o viaje en curso.

### Turnos y asignaciones (ADM-03)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/admin/shifts` | Turnos en orden de inicio (`from`, `to`, `driverId`, `vehicleId`, `status=planned\|in_progress\|finished`, `page`, `limit`), con su cumplimiento y la tolerancia vigente |
| POST | `/api/admin/shifts` | Crea un turno: `{ driverId, vehicleId, plannedStartAt, plannedEndAt, trips: [{ routeId, plannedStartAt, plannedEndAt? }] }` |
| GET | `/api/admin/shifts/:id` | Detalle: viajes planificados y realizados, cumplimiento, justificaciones, bitácora del vehículo e incidencias; `editable` indica si aún se puede modificar |
| PATCH | `/api/admin/shifts/:id` | Modifica un turno que aún no comienza (solo los campos enviados; `trips` reemplaza todos los viajes) |
| DELETE | `/api/admin/shifts/:id` | Elimina un turno que aún no comienza |
| GET | `/api/admin/settings/operation` | Margen de tolerancia para identificar atrasos |
| PUT | `/api/admin/settings/operation` | Cambia el margen: `{ delayToleranceMinutes }` (de 0 a 120) |

- Un conductor o un vehículo no puede tener turnos con horarios superpuestos; el error 409 indica el campo en `field` (`driverId` o `vehicleId`).
- Solo se asignan conductores habilitados y vehículos habilitados en estado operativo, con o sin observaciones.
- Un turno dura como máximo 16 horas y tiene entre 1 y 30 viajes, que deben comenzar dentro de su horario y en orden; un error en un viaje indica su posición en `position`.
- Crear, modificar o eliminar un turno avisa al conductor (NTF-02).

### Monitoreo de la operación (ADM-04)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/admin/monitoring/summary` | Resumen: vehículos en circulación y con ubicación atrasada, turnos en curso, sin iniciar (con su lista) y de las próximas 24 horas, vehículos por estado, incidencias abiertas y paradas solicitadas |
| GET | `/api/admin/monitoring/vehicles` | Vehículos con un viaje en curso (`lineId`, `vehicleStatus`, `stale=true`), con su conductor, línea, última ubicación, avance y paradas solicitadas |
| GET | `/api/admin/monitoring/vehicles/:id` | Estado de un vehículo: viaje en curso con su avance y paraderos con paradas solicitadas, conductor, turno con sus viajes e incidencias |

- Una ubicación se considera atrasada después de 30 segundos sin actualizarse; se muestra la última posición conocida y el viaje sigue en curso.
- Un turno aparece sin iniciar cuando pasó su hora de inicio más el margen de tolerancia.

### Líneas, recorridos y paraderos (ADM-01)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/api/admin/lines` | Líneas (`search`, `status=active\|suspended\|inactive`, `page`, `limit`), con sus recorridos |
| POST | `/api/admin/lines` | Crea una línea: `{ code, name, color, status? }` (color `#RRGGBB`) |
| GET | `/api/admin/lines/:id` | Detalle: recorridos con sus paraderos en orden, horarios y viajes en curso (`tripsInProgress`) |
| PATCH | `/api/admin/lines/:id` | Modifica una línea (solo los campos enviados) |
| DELETE | `/api/admin/lines/:id` | Deja la línea fuera de servicio (`inactive`) |
| GET | `/api/admin/routes` | Recorridos (`lineId`, `status`, `search`) |
| POST | `/api/admin/routes` | Crea un recorrido: `{ lineId, name, direction: outbound\|inbound, status?, stopIds?, schedules? }` |
| GET | `/api/admin/routes/:id` | Detalle con su línea, paraderos, horarios y `tripsInProgress` |
| PATCH | `/api/admin/routes/:id` | Modifica `name`, `direction` o `status` |
| DELETE | `/api/admin/routes/:id` | Desactiva el recorrido |
| PUT | `/api/admin/routes/:id/stops` | Reemplaza los paraderos en orden: `{ stopIds }` (de 1 a 100, sin repetir; el primero es el inicio y el último, el término) |
| PUT | `/api/admin/routes/:id/schedules` | Reemplaza los horarios: `{ schedules: [{ days: [1-7], startTime, endTime }] }` (hasta 20; si el término es anterior al inicio, termina al día siguiente) |
| GET | `/api/admin/stops` | Paraderos (`search`, `status=active\|inactive`, `page`, `limit`) |
| POST | `/api/admin/stops` | Crea un paradero: `{ code, name, latitude, longitude }` |
| GET | `/api/admin/stops/:id` | Detalle con las líneas y recorridos que pasan por él |
| PATCH | `/api/admin/stops/:id` | Modifica un paradero (solo los campos enviados) |
| DELETE | `/api/admin/stops/:id` | Desactiva el paradero |

- Un código de línea o de paradero repetido, o un segundo recorrido en el mismo sentido de una línea, responde 409 con el campo en `field` (`code` o `direction`).
- Una línea suspendida se muestra a los pasajeros con un aviso, pero los conductores no pueden iniciar viajes en ella. Una línea o un recorrido inactivo no se muestra a los pasajeros ni se puede asignar a turnos.
- Un paradero inactivo deja de mostrarse en los recorridos y no se puede agregar a uno (409 con `field: "stopIds"`); un recorrido que ya lo tenía puede conservarlo al reordenar sus paraderos.
- Mientras un recorrido tenga viajes en curso, cambiar sus paraderos o su sentido responde 409 con `tripsInProgress`, para no alterar esos viajes. El nombre, los horarios y el estado sí se pueden cambiar.

## Comandos útiles

| Carpeta | Comando | Para qué |
|---|---|---|
| `Backend` | `npm run dev` | API con reinicio automático |
| `Backend` | `npm run seed` | Cargar los datos iniciales |
| `Frontend` | `npx expo start` | Iniciar la app (Expo Go) |
| `Frontend` | `npm run lint` | Revisar el código con ESLint |
| `Frontend` | `npm run icons` | Generar los íconos PNG desde `assets/logo.svg` |
| `Frontend` | `npm run sound` | Generar el tono de alerta de parada (`assets/sounds/alerta-parada.wav`) |

## Estructura

```
Backend/
  src/
    config/       configuración (base de datos, sesión, preferencias, red, operación)
    controllers/  reciben la petición y arman la respuesta
    middlewares/  autenticación, roles, validación, subida de fotos
    models/       modelos de Sequelize (usuarios, red, viajes, turnos)
    routes/       rutas de la API (/api/auth, /api/users, /api/lines, /api/stops, /api/vehicles, /api/trips, /api/driver, /api/admin)
    services/     reglas de negocio
    seeders/      datos iniciales
Frontend/
  assets/         logo (logo.svg), íconos generados y tono de alerta
  src/
    app/          pantallas (expo-router: cada archivo es una ruta)
    api/          cliente de la API
    components/   componentes reutilizables
    context/      sesión, favoritos, tema, avisos, viaje del conductor y alertas de parada
    hooks/        carga de datos y listas paginadas
    lib/          formatos, validaciones y utilidades
    theme/        colores (paleta oficial), fuentes y espacios
```

## Flujo de trabajo con Git

- `main`: versiones estables.
- `Develop`: integración del trabajo del equipo.
- Cada requerimiento se desarrolla en una rama `feat/<nombre>` creada desde `Develop`, y vuelve a `Develop` mediante un pull request.
- Los commits siguen [Conventional Commits](https://www.conventionalcommits.org/es/): `feat`, `fix`, `docs`, `refactor`, `test` y `chore`.
