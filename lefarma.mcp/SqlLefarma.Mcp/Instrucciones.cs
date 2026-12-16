namespace SqlLefarma.Mcp;

public static class Instrucciones
{
    public const string Texto = """
        sql-lefarma consulta SQL Server a través de la API de Lefarma con la API key personal de quien lo instaló: actúa con sus permisos (sql.ver para leer, sql.gestionar para la bandeja y el conocimiento).

        Orden de trabajo:
        1. sql_list_environments: quién eres y qué conexiones hay. Cada herramienta pide la conexión por id o por nombre.
        2. Antes de tocar la base viva busca lo aprendido: sql_search_knowledge (fichas y consultas), sql_search_queries con el SQL que piensas correr (te da las consultas parecidas que ya funcionaron) y sql_recent_history con search. La búsqueda es por palabras, sin acentos ni plurales: prueba sinónimos y nombres de tabla si no encuentras.
        3. sql_describe_table o sql_query para leer. Solo SELECT o WITH, una sentencia, sin USE: la base va en el parámetro database; si se omite, se usa la base principal de la conexión (sql_list_environments la muestra).
        4. Lo que descubras de una tabla, procedimiento o proceso de negocio se guarda con sql_record_knowledge; un hallazgo que cruza varias fichas va como type="nota". Luego conéctalo con sql_link_knowledge (usa, alimenta, fk, documenta o relacionada) para que se vea en el grafo; quita conexiones equivocadas con sql_unlink_knowledge. Corrige el título o propósito de tus consultas aprendidas con sql_update_learned_query.
        5. Prohibido modificar la base desde aquí: el MCP solo lee con la credencial de solo lectura y sql_query devuelve error si el SQL trae INSERT, UPDATE, DELETE, MERGE, DDL, EXEC, SELECT INTO u otra escritura. Toda modificación pasa por el buzón: sql_queue_add, y una persona la ejecuta en Configuración → SQL. El SQL empieza con USE <base>;, es idempotente, incluye el SELECT de ensayo y trae rollback (o el motivo de no tenerlo). No intentes rodear la restricción por otra vía.
        6. Sigue tu bandeja con sql_queue_get (estado, resultado, resultados, mensajesEjecucion, versión, versiones y el hilo completo de mensajes con la persona; el SQL solo con include_sql=true) y sql_queue_list (cabeceras con estado y versión). Revisa el estado, los resultados y los mensajes antes de actuar y responde en el hilo con sql_queue_message. Si la persona pide ajustes, itera con sql_queue_update o sql_queue_set_rollback: cada edición guarda una versión nueva (v+1) y conserva las anteriores; pasa expected_version con la versión que leíste o la API rechazará la edición si cambió.

        Alcance: la bandeja, las consultas aprendidas y el historial son del perfil de la API key; el conocimiento de las bases es compartido por todos.
        Artricenter_Produccion y Artricenter_ProduccionDev están en compatibility_level 100: sin CREATE OR ALTER, sin STRING_AGG; usa TRY_CAST.
        """;
}
