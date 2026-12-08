![Portada](manual/img/portada.png){height=8.6in}

```{=openxml}
<w:p><w:r><w:br w:type="page"/></w:r></w:p>
```

# Introducción

Este manual explica cómo usar el módulo de Educación Médica del sistema Lefarma: qué hace cada pantalla, en qué orden se trabaja y qué hacer en cada paso.

### ¿Qué hace el módulo?

El módulo concentra el ciclo completo de los talleres y visitas a hospitales:

1. Se integra el catálogo de hospitales, productos y regiones.
2. Cada mes se crea una **selección mensual** con los hospitales que se visitarán y la meta de talleres.
3. La selección se firma y se convierte en **rutas**: visitas asignadas a un Ejecutivo de Ventas (EV) y a un Especialista de Producto (EP) por región.
4. Los equipos programan talleres sobre sus visitas y capturan costos.
5. La **matriz de talleres** (el documento mensual que concentra los talleres, recursos y costos) se autoriza en cadena: Gerencia de Ventas, Coordinación Administrativa y Dirección Corporativa.
6. Los equipos ejecutan los talleres, registran asistencia y suben evidencias.

> Las imágenes de este manual se tomaron en un ambiente de pruebas con datos de ejemplo. Los nombres de hospitales, personas y montos pueden variar en el sistema real.

**Módulo en desarrollo.** Este manual documenta la versión actual del módulo, que sigue en construcción. Algunas pantallas pueden cambiar, reorganizarse o no estar disponibles todavía; la versión vigente del sistema es la que manda.

Las marcas rojas en las capturas señalan el botón, campo o sección que se describe en el paso correspondiente.

```{=openxml}
<w:p><w:r><w:br w:type="page"/></w:r></w:p>
```

**Índice**

```{=openxml}
<w:p>
  <w:r><w:fldChar w:fldCharType="begin"/></w:r>
  <w:r><w:instrText xml:space="preserve"> TOC \o "1-2" \h \z \u </w:instrText></w:r>
  <w:r><w:fldChar w:fldCharType="separate"/></w:r>
  <w:r><w:t>Presione F9 para actualizar el índice.</w:t></w:r>
  <w:r><w:fldChar w:fldCharType="end"/></w:r>
</w:p>
```

*Si el índice aparece vacío o sin números de página, haga clic derecho sobre él y elija "Actualizar campo" (o presione F9).*

```{=openxml}
<w:p><w:r><w:br w:type="page"/></w:r></w:p>
```

# Cómo usar este manual

El manual está dividido en dos partes según el trabajo de cada persona:

- **Parte I — Ejecutivos de Ventas y Especialistas de Producto:** su trabajo diario en el calendario, los talleres y sus hospitales asignados.
- **Parte II — Coordinación, gerencia y administración:** catálogos, selección mensual, supervisión de rutas, costos y autorización de la matriz.

Las pantallas comunes (acceso, panel de inicio y glosario) aplican a todos los roles.

### Roles y accesos

| Rol | Qué hace en el módulo | Pantallas principales |
|---|---|---|
| Dirección Corporativa (DC) | Autoriza la matriz de talleres del mes y da seguimiento global. | Panel de rutas, matriz |
| Coordinación Administrativa (CA) | Revisa costos y firma la matriz; valida material. | Matriz, costos |
| Gerencia de Ventas (GV) | Firma la selección mensual y la matriz de su gerencia; concentra el trabajo de sus equipos. | Selección mensual, panel de rutas, matriz |
| Ejecutivo de Ventas (EV) | Visita al hospital, captura y da seguimiento a los talleres de su equipo. | Panel de rutas, mis hospitales |
| Especialista de Producto (EP) | Imparte el taller, registra asistencia y sube evidencias. | Panel de rutas, mis hospitales |
| Coordinación de Educación Médica (CEM) | Administra catálogos, parámetros y la configuración del módulo; supervisa la operación. | Catálogos, selección, panel de rutas |
| Auxiliar Administrativo de Educación Médica (AEM) | Registra costos y da seguimiento a la matriz. | Matriz, costos |

Los accesos dependen de los permisos asignados a cada usuario. Si una opción del menú no aparece, significa que el usuario no tiene permiso para esa sección.

### Cómo entrar

1. Abra el navegador y entre a la dirección del sistema.
2. Escriba su nombre de usuario y presione **Continuar**.

![Acceso — nombre de usuario](manual/img/01-01-login-usuario.png)

3. Escriba su contraseña y presione **Continuar**. El sistema abre el panel de inicio del módulo.

![Acceso — contraseña](manual/img/01-02-login-contrasena.png)

Para cerrar la sesión, use el botón **Cerrar Sesión** del menú del usuario, en la esquina superior derecha.

## Panel de inicio (Dashboard)

**Quién la usa:** todos los roles.

Al entrar, el módulo muestra un resumen del mes en curso.

![Dashboard](manual/img/01-03-dashboard.png)

De arriba hacia abajo:

- **Talleres del mes:** cuántos talleres hay registrados en el periodo y cuántos ya se realizaron.
- **Pendientes de firma:** documentos que esperan una firma suya.
- **Costo del mes:** suma de los costos capturados en los talleres del periodo.
- **Matriz general del mes:** acceso directo a la matriz de talleres de cada gerencia. El botón **Abrir matriz** lleva al panel de rutas con la vista de matriz activa.
- **Accesos rápidos:** botones a los catálogos, a Parámetros, a Scoring y a la Selección Mensual.
- **Últimos talleres del mes:** lista de los talleres más recientes con hospital, fecha, equipo, estado, participantes y costo.

El botón **Actualizar** vuelve a consultar la información.

# Parte I — Ejecutivos de Ventas y Especialistas de Producto

Esta parte cubre el trabajo diario de los equipos en los hospitales: el calendario de visitas, la programación de talleres y la lista de hospitales asignados.

## 1. Panel de rutas: el trabajo diario

**Quién la usa:** Ejecutivos de Ventas y Especialistas de Producto. También la usan Gerencia de Ventas y Coordinación de Educación Médica para supervisar.

El panel de rutas muestra las visitas del mes y permite asignar responsables, reprogramar y dar seguimiento a los talleres del equipo.

![Panel de rutas — semana](manual/img/04-01-calendario-semana.png)

En la parte superior:

- **DICIEMBRE 2026:** periodo visible. Las flechas cambian de mes.
- **51 hospitales · 10 regiones · 1/3 con rutas:** resumen del periodo.
- **Ver selecciones:** abre la selección mensual que alimenta las rutas.
- **Abrir matriz:** vista de supervisión de la matriz (ver Parte II).
- **Generar propuesta:** genera las rutas del mes a partir de las selecciones cerradas.
- **Formato:** Calendario o Tabla.
- **Periodo:** Día, Semana o Mes.
- **Agrupación:** Especialista o Ejecutivo.
- **Sugerencias:** propone especialistas para las visitas sin responsable.
- **Responsable:** muestra la carga de trabajo por persona.
- **Filtros:** filtra por región, estado, gerencia o tipo de visita.

Debajo del encabezado se muestra el **Resumen** (actividades, talleres, conflictos y visitas sin responsable) y los botones de **Gerencias** (Descentralizado, IMSS, IMSS Bienestar y Privado). Al activar o desactivar una gerencia se filtra todo el panel.

### 1.1 Vistas del calendario

- **Día:** una columna por equipo, con las visitas del día.

![Panel de rutas — día](manual/img/04-02-calendario-dia.png)

- **Mes:** vista general del mes con las visitas por día.

![Panel de rutas — mes](manual/img/04-03-calendario-mes.png)

- **Tabla:** listado de visitas con hospital, región, equipo, ruta y estado.

![Panel de rutas — tabla](manual/img/04-04-vista-tabla.png)

En las tarjetas del calendario:

- **Visita:** visita planeada (color claro).
- **Taller:** visita con taller programado.
- **Conflicto:** la visita tiene un problema por resolver (por ejemplo, hospital sin especialista).
- **Bloqueado:** la visita no se puede mover.
- **Extraordinario:** visita fuera de la planeación.
- **Cambio pendiente:** hay una solicitud de cambio.

### 1.2 Inspector de la visita

Al hacer clic en una visita se abre el inspector del lado derecho.

![Inspector de visita](manual/img/04-05-inspector-visita.png)

El inspector muestra:

- **Detalle:** fecha, hora, conflictos detectados y tipo de visita.
- **Talleres:** talleres programados en esa visita.
- **Actividad:** historial de cambios.
- **Ejecutivo responsable:** permite cambiar al ejecutivo.
- **Especialista:** propone al especialista con menor carga y permite asignarlo, o elegir otro manualmente.
- **Reprogramar visita:** cambia la fecha y mueve la visita.

![Inspector — especialista sugerido](manual/img/04-13-inspector-especialista.png)

Para asignar al especialista sugerido, presione **Aplicar** en la tarjeta de la sugerencia.

![Inspector — especialista asignado](manual/img/04-14-inspector-especialista-asignado.png)

### 1.3 Sugerencias de especialista

El botón **Sugerencias** abre un panel con los hospitales que no tienen especialista y la propuesta del sistema para cada uno.

![Sugerencias de especialista](manual/img/04-06-sugerencias-especialista.png)

- La lista muestra la carga actual del especialista (visitas en la semana y en el mes) y el motivo de la sugerencia.
- **Asignar** asigna la sugerencia a esa visita.
- **Asignar seleccionadas** aplica varias sugerencias a la vez.

### 1.4 Programar un taller

1. Abra la pestaña **Visitas sin taller** de la matriz o use **Registrar taller** desde Mis hospitales.
2. Localice la visita y presione **Crear taller**.
3. Capture los datos del taller: fecha, hora, participantes estimados, tipo de taller, producto, cantidad, tema y notas.
4. Presione **Programar taller**.

![Programar taller](manual/img/04-09-programar-taller.png)

![Programar taller — llenado](manual/img/04-15-programar-taller-llenado.png)

El hospital y los responsables se heredan de la visita. Si el ejecutivo no tiene matriz individual, el producto se toma como predeterminado.

![Matriz con el taller programado](manual/img/04-16-matriz-taller-creado.png)

### 1.5 Talleres del equipo y detalle del taller

En la pestaña **Por equipo**, el ícono de ver detalle abre la matriz concentrada del equipo (el resumen de sus talleres).

![Talleres del equipo](manual/img/04-10-talleres-equipo.png)

Cada taller tiene su detalle con el estado, tipo, tema, fecha, hora, participantes, lugar, recursos y observaciones.

![Detalle del taller](manual/img/04-17-taller-detalle.png)

Desde la tabla de talleres se accede a **Material**, **Asistencia** y **Evidencias**, según el paso del taller y los permisos del usuario.

## 2. Mis hospitales del mes

**Quién la usa:** Especialistas de Producto y Ejecutivos de Ventas.

Esta pantalla muestra las visitas confirmadas de sus equipos en el mes.

![Mis hospitales del mes](manual/img/06-04-mis-hospitales.png)

- **Hospitales asignados:** total de visitas del mes.
- **Visitas hoy:** visitas de la fecha actual.
- **Esta semana:** visitas de la semana en curso.
- La tabla muestra el hospital, la fecha, la posición en la ruta, la ruta y el estado.
- **Registrar taller** abre el calendario en la visita para programar el taller.

![Registrar taller desde Mis hospitales](manual/img/06-05-mis-hospitales-registrar-taller.png)

Al presionar **Registrar taller**, el sistema abre la visita en el panel de rutas con el formulario de programación listo. El hospital y los responsables se heredan de la visita.

# Parte II — Coordinación, gerencia y administración

Esta parte cubre la configuración del módulo, la selección mensual de hospitales y la supervisión y autorización de la matriz de talleres.

## 3. Catálogos

**Quién la usa:** Coordinación de Educación Médica y usuarios con permisos de configuración.

Los catálogos son la base de datos del módulo. Antes de planear un mes, deben estar correctos los hospitales, los productos, las regiones, los parámetros y las personas.

### 3.1 Colaboradores

**Quién la usa:** Coordinación de Educación Médica.

La pantalla de Colaboradores concentra a las personas que participan en la operación. Tiene tres pestañas:

- **Ejecutivos:** dueños comerciales de una región.
- **Suplentes:** personas que cubren a un ejecutivo cuando no está disponible.
- **Especialistas:** personas que imparten los talleres.

![Colaboradores — ejecutivos](manual/img/02-01-colaboradores-ejecutivos.png)

En la parte superior se muestra el conteo de ejecutivos, suplentes, especialistas y la cobertura total. La tabla indica la persona, su gerencia, su región y si está activa.

Para buscar, escriba en el campo de búsqueda o use **Filtros**. El botón **Nuevo ejecutivo** abre el alta:

![Colaboradores — nuevo ejecutivo](manual/img/02-03-colaboradores-nuevo.png)

1. Elija la persona en **Persona**.
2. Elija la **Región** que cubrirá.
3. Presione **Asignar región**.

Un ejecutivo puede cubrir una o más regiones de la misma gerencia.

La pestaña **Especialistas** muestra a los especialistas de producto con sus gerencias y su región preferida:

![Colaboradores — especialistas](manual/img/02-02-colaboradores-especialistas.png)

### 3.2 Hospitales

**Quién la usa:** Coordinación y usuarios con permisos de consulta.

El catálogo de hospitales combina la información de la institución con los datos que agrega el módulo (quirófanos, anestesias y clasificación).

![Hospitales — tabla](manual/img/02-04-hospitales-tabla.png)

- Las pestañas superiores filtran por institución: **Descentralizado**, **IMSS** (Instituto Mexicano del Seguro Social) e **IMSS Bienestar** (Servicios de Salud del Instituto Mexicano del Seguro Social para el Bienestar).
- **Tabla** muestra el listado con CLUES (Clave Única de Establecimientos de Salud), ubicación, clasificación, capacidad y anestesias.
- **Mapa** muestra la ubicación de los hospitales.

![Hospitales — mapa](manual/img/02-05-hospitales-mapa.png)

Use **Buscar** para localizar un hospital por nombre, CLUES o nombre corto. **Sincronizar** vuelve a traer los hospitales de la institución. **Filtros** permite acotar por estado, clasificación, quirófanos o anestesias.

### 3.3 Productos

**Quién la usa:** Coordinación y usuarios con permisos de consulta.

El catálogo de productos es de solo lectura: se alimenta del sistema institucional.

![Productos](manual/img/02-06-productos.png)

Muestra la clave, el nombre, la descripción corta, el tipo y la marca. Use el buscador para localizar un producto por clave o nombre.

### 3.4 Regiones

**Quién la usa:** Coordinación de Educación Médica.

Cada gerencia tiene su propio catálogo de regiones y su propio mapa de estados.

![Regiones](manual/img/02-07-regiones.png)

- Las pestañas superiores cambian entre gerencias (**Descentralizado** e **IMSS**).
- La tabla muestra la región, los estados que agrupa, cuántos hospitales tiene y si está activa.
- **Nueva región** crea una región para la gerencia seleccionada.
- **Aplicar mapeo** reasigna los hospitales según los estados configurados.

Una misma entidad federativa puede pertenecer a una región de IMSS y a una región de Descentralizado al mismo tiempo. La Ciudad de México no tiene región asignada por estado: sus hospitales se asignan manualmente desde el catálogo de Hospitales.

### 3.5 Parámetros

**Quién la usa:** Coordinación de Educación Médica.

Parámetros define los factores con los que el sistema estima el volumen de anestesias de cada hospital.

![Parámetros — anestesias](manual/img/02-08-parametros-anestesias.png)

1. Elija el **Año de configuración**.
2. Ajuste los factores: cirugías por día por quirófano, días laborables al año y el porcentaje de anestesias generales y regionales.
3. Presione **Guardar factores**.
4. Si cambió los factores, presione **Recalcular anestesias** para actualizar los hospitales.

El panel **¿Cómo se calculan las anestesias?** explica la fórmula y el efecto de cada factor. La pestaña **Planificación y reglas** contiene los parámetros de planeación (por ejemplo, los límites de visitas por día y por semana).

![Parámetros — planificación y reglas](manual/img/02-09-parametros-planificacion.png)

### 3.6 Scoring

**Quién la usa:** Coordinación de Educación Médica.

Scoring (puntuación) define los pesos (puntos que aporta cada criterio) con los que el sistema propone al especialista más conveniente para cada visita.

![Scoring](manual/img/02-10-scoring.png)

- **Listado de configuración:** versiones de la configuración. Solo una versión está activa y en uso; las configuraciones ya usadas no se pueden editar.
- **Nueva versión:** crea una versión nueva cuando se necesiten cambiar los pesos.
- **Sugerencia de especialistas:** pesos de cada criterio (misma ciudad, misma institución, historial, penalizaciones por carga de trabajo).
- **Guardar pesos:** aplica los cambios a la versión en edición.

## 4. Selección mensual

**Quién la usa:** Gerencia de Ventas, Gerencia General y Coordinación de Educación Médica.

La selección mensual es la lista de hospitales que se visitarán en un mes, con la meta de talleres y la asignación de ejecutivos por región.

![Selección mensual — listado](manual/img/03-01-seleccion-listado.png)

La tabla muestra, por cada selección: gerencia, objetivo de talleres, número de hospitales, estado, etapa actual, quién la creó, fecha de creación y acciones.

Estados posibles:

- **Creada:** la selección está en captura. Aún se puede editar.
- **Pendiente de tu firma:** espera una firma.
- **Cerrada:** ya fue autorizada y habilita la planeación de rutas.
- **Cancelada:** ya no se usará.

Las acciones de cada fila son: ver detalle, editar, abrir rutas, firmar, historial y archivos.

### 4.1 Crear una selección

1. Presione **Crear selección**.
2. Elija el **Tipo de gerencia**.
3. Elija el **Mes de planeación**. Solo se permiten meses futuros.
4. Escriba el **Objetivo de talleres del mes**.
5. Presione **Crear**.

![Selección mensual — nueva](manual/img/03-02-seleccion-nueva-vacia.png)

![Selección mensual — nueva, llena](manual/img/03-03-seleccion-nueva-llenada.png)

Cada gerencia firma su propia selección. Al crearla, el sistema abre el detalle para continuar con la captura de hospitales.

![Selección mensual — listado con la nueva selección](manual/img/03-04-seleccion-lista-con-nueva.png)

### 4.2 Detalle de la selección

El detalle muestra el resumen de la selección y los hospitales agrupados por región.

![Selección mensual — detalle](manual/img/03-05-seleccion-detalle.png)

- **Resumen:** hospitales, regiones, objetivo de talleres y alertas.
- **Agregar hospital:** agrega un hospital de forma manual.
- **Sugerir hospitales:** abre la selección asistida por puntaje.
- **Regiones:** cada tarjeta muestra los hospitales de la región. Al expandirla aparecen el ejecutivo de la región, el especialista sugerido y la tabla de hospitales con su puntaje (score).
- **Dividir región:** separa una región en dos para repartir mejor la carga.
- **Mapa:** ubica los hospitales de la selección.

Para asignar al ejecutivo de una región, elija la persona en **Ejecutivo de la región**. El especialista es opcional en este paso; el sistema lo propone con base en el score.

### 4.3 Selección asistida de hospitales

El botón **Sugerir hospitales** abre un ranking de hospitales ordenado por puntaje.

![Selección asistida de hospitales](manual/img/03-06-seleccion-sugerir-hospitales.png)

1. Revise los **pesos efectivos** del cálculo (agrupabilidad geográfica, recencia, cobertura, anestesias y quirófanos).
2. Use los filtros para acotar por estado, tipo de hospital o región.
3. Marque los hospitales que desea agregar.
4. Presione **Agregar hospitales**.

El botón **Generar de nuevo** recalcula el ranking.

### 4.4 Agregar un hospital manualmente

![Agregar hospital a la selección](manual/img/03-07-seleccion-agregar-hospital.png)

1. Busque y elija el **Hospital**.
2. Opcionalmente, indique el **Producto a promocionar** y las **Observaciones**.
3. Presione **Agregar**.

### 4.5 Firmar y enviar la selección

El botón **Firmar** abre las acciones disponibles para el paso actual. En una selección recién creada, la acción es **Enviar**.

![Firma de la selección](manual/img/03-09-seleccion-firmar.png)

Antes de enviar, la selección debe tener un ejecutivo asignado en todas sus regiones. Si falta alguna, el sistema lo indica y no permite continuar.

1. Presione **Enviar**.
2. Escriba un comentario si lo considera necesario.
3. Presione **Confirmar enviar**.

![Confirmar el envío de la selección](manual/img/03-10-seleccion-enviar-confirmar.png)

La selección pasa a la firma de Gerencia General. El encabezado muestra el paso actual y el botón **Firmar** las acciones de ese paso.

![Selección enviada — firma de Gerencia General](manual/img/03-11-seleccion-enviada.png)

4. Presione **Autorizar** para firmar como Gerencia General.

![Firma de Gerencia General](manual/img/03-12-seleccion-firma-gg.png)

5. Agregue un comentario si es necesario y presione **Confirmar autorizar**.

![Confirmar la firma de Gerencia General](manual/img/03-13-seleccion-firma-gg-confirmar.png)

La selección pasa a la firma del Gerente de Ventas de la gerencia.

![Selección en firma del Gerente de Ventas](manual/img/03-14-seleccion-firma-gv.png)

6. Presione **Cerrar** para concluir la firma.

![Confirmar el cierre de la selección](manual/img/03-15-seleccion-firma-gv-confirmar.png)

Al cerrarse, la selección queda autorizada y habilita la planeación de rutas.

![Selección cerrada](manual/img/03-16-seleccion-cerrada.png)

Todas las firmas y comentarios quedan registrados en el historial:

![Historial de la selección](manual/img/03-17-seleccion-historial-completo.png)

El botón **Imprimir** genera el documento de la selección con el formato oficial.

## 5. Panel de rutas: supervisión y matriz

**Quién la usa:** Gerencia de Ventas, Coordinación Administrativa, Dirección Corporativa y Coordinación de Educación Médica.

Esta sección cubre la supervisión del mes y la autorización de la matriz de talleres. Las vistas del calendario, el inspector de la visita y la programación de talleres se explican en la Parte I, capítulo 1; aquí se revisa el trabajo de todos los equipos.

### 5.1 Matriz operativa

El botón **Abrir matriz** (o la vista **Matriz**) muestra la matriz de talleres de la gerencia seleccionada.

![Matriz operativa](manual/img/04-07-matriz-operativa.png)

La matriz se organiza por **gerencia y mes**; para verla debe estar seleccionada una sola gerencia. La franja superior muestra el documento, el paso actual y los botones **Imprimir**, **Historial** y **Firmar**.

La sección **Salud de la matriz** resume:

- Visitas planeadas, con taller y sin taller.
- Talleres registrados.
- Talleres sin recursos y sin costo.
- Talleres fuera de la versión de rutas.
- Solicitudes de cambio pendientes.

Las pestañas inferiores organizan el trabajo:

- **Por equipo:** una fila por equipo (EV + EP) con sus talleres, visitas sin taller y costo total.
- **Hospitales:** concentrado por hospital.
- **Visitas sin taller:** visitas que aún no tienen taller programado.

![Visitas sin taller](manual/img/04-08-matriz-visitas-sin-taller.png)

### 5.2 Generar la propuesta de rutas

El botón **Generar propuesta** crea las rutas del mes para cada selección cerrada.

![Generar propuesta](manual/img/04-11-generar-propuesta.png)

- **Generar propuesta:** crea la propuesta de rutas de una selección.
- **Regenerar propuesta:** reemplaza la propuesta anterior de esa selección.

La propuesta se revisa en el calendario y se autoriza desde la matriz.

### 5.3 Firmar la matriz

La matriz se autoriza en cadena: Gerente de Ventas de la gerencia, Coordinación Administrativa y Dirección Corporativa. En cada paso, el botón **Firmar** muestra la acción disponible.

![Firma de la matriz](manual/img/04-12-matriz-firmar.png)

1. Presione la acción del paso (por ejemplo, **Enviar**).
2. Agregue un comentario si es necesario y adjunte documentos si aplica.
3. Presione **Confirmar enviar**.

![Confirmar el envío de la matriz](manual/img/04-18-firma-enviar-confirmar.png)

La matriz pasa a la firma del Gerente de Ventas de la gerencia.

![Matriz enviada a firma del Gerente de Ventas](manual/img/04-19-matriz-enviada.png)

4. Presione **Autorizar** para firmar.

![Firma del Gerente de Ventas](manual/img/04-20-firma-gv.png)

5. Confirme la autorización.

![Confirmar la autorización del Gerente de Ventas](manual/img/04-21-firma-autorizar-confirmar.png)

La matriz pasa al registro de costos del Auxiliar Administrativo de Educación Médica.

![Matriz en registro de costos](manual/img/04-22-matriz-costos-aem.png)

6. Abra los talleres del equipo y presione **Costos** en cada taller.
7. Capture el costo unitario de cada recurso; el subtotal y el total se calculan solos.
8. Presione **Guardar costos**.

![Costos del taller](manual/img/04-23-costos-taller.png)

![Costos capturados](manual/img/04-24-costos-taller-llenado.png)

![Costos guardados](manual/img/04-25-costos-guardados.png)

9. Presione **Firmar** y **Enviar** para pasar la matriz a la revisión de la Coordinación Administrativa.

![Firma del registro de costos](manual/img/04-26-firma-aem.png)

10. La Coordinación Administrativa revisa los costos y presiona **Autorizar**.

![Matriz en revisión de costos](manual/img/04-27-matriz-ca.png)

![Firma de la revisión de costos](manual/img/04-28-firma-ca.png)

![Confirmar la autorización de costos](manual/img/04-29-firma-ca-confirmar.png)

Finalmente, Dirección Corporativa cierra la matriz. Al cerrarla, las rutas quedan confirmadas, los talleres pasan a autorizados y las asignaciones se publican para los equipos.

![Matriz cerrada](manual/img/04-33-matriz-cerrada.png)

El historial concentra todas las firmas, devoluciones y comentarios del flujo:

![Historial de la matriz](manual/img/04-34-matriz-historial.png)

## 6. Seguimiento

**Quién la usa:** Gerencia de Ventas y Dirección.

Las pantallas de Indicadores y Panel del mes se encuentran en desarrollo y no forman parte de esta versión operativa del manual. Cuando estén disponibles, se agregarán a esta parte con sus propios pasos y capturas.

## Glosario

| Término | Significado |
|---|---|
| **AEM** | Auxiliar Administrativo de Educación Médica. Recibe la matriz, costea, elabora el calendario, gestiona material y registra evidencias. |
| **CA** | Coordinación Administrativa. Revisa costos contra las políticas, firma la matriz y genera el pedido interno. |
| **CEM** | Coordinación de Educación Médica. Revisa el material didáctico, coordina la reunión anual y presenta los indicadores. |
| **DC** | Dirección Corporativa. Autoriza el material didáctico, el programa anual y la matriz mensual. |
| **EP** | Especialista de Producto. Imparte el taller, captura la asistencia y sube las evidencias. |
| **EV** | Ejecutivo de Ventas. Visita el hospital, captura y da seguimiento a los talleres de su equipo. |
| **GG** | Gerencia General. Firma las selecciones mensuales. |
| **GV** | Gerencia de Ventas. Concentra y firma la matriz de su gerencia y notifica a sus ejecutivos. |
| **IMSS** | Instituto Mexicano del Seguro Social. Una de las gerencias de la operación. |
| **IMSS Bienestar** | Servicios de Salud del Instituto Mexicano del Seguro Social para el Bienestar. Gerencia de la operación. |
| **CLUES** | Clave Única de Establecimientos de Salud. Identificador oficial del hospital. |
| **HGZ** | Hospital General de Zona. Tipo de sede de taller. |
| **UMAE** | Unidad Médica de Alta Especialidad. Tipo de sede de taller. |
| **SIA** | Servicio Integral de Anestesia. Los hospitales con SIA se visitan; sin SIA son venta directa. |
| **Matriz** | Documento mensual por gerencia que concentra los talleres, recursos y costos que se autorizan. |
| **Ruta** | Conjunto de visitas asignadas a un equipo (EV + EP) en una región y periodo. |
| **Selección mensual** | Lista de hospitales y meta de talleres de un mes para una gerencia. |
| **Score** | Puntaje con el que el sistema recomienda hospitales y especialistas. |
| **Visita** | Actividad planeada en un hospital. Puede convertirse en taller. |

<!--
NOTAS DE PRODUCCIÓN (no se exportan al Word):
- Capturas tomadas el 08-dic-2026 en el ambiente de desarrollo (usuario 21 y especialista 11).
- El manual está dividido en dos partes: Ejecutivos/Especialistas y Coordinación/Gerencia.
- Portada en la página 1, introducción en la 2 e índice en la 3. El índice es un campo TOC: se actualiza con F9 en Word/LibreOffice.
- Bandeja de Autorizaciones y Programa Anual se excluyeron por decisión del usuario (se quitarán del módulo).
- Indicadores y Panel del mes siguen en desarrollo; solo se mencionan.
- La opción Ayuda del menú devuelve 404; no se documenta.
- Datos de ejemplo: selección Febrero 2027 creada, selección Enero 2027 cerrada, matriz de diciembre cerrada con costo de $7,551.00 y talleres de muestra.
- Al exportar a DOCX, verificar que todas las imágenes existan en manual/img/ y que pandoc las incruste (word/media/).
-->
