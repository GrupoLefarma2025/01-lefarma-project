namespace SqlLefarma.Mcp;

public static class Instrucciones
{
    public const string Texto = """
        sql-lefarma consulta SQL Server a través de la API de Lefarma con la API key personal de quien lo instaló: actúa con sus permisos (sql.ver para leer, sql.gestionar para la bandeja y el conocimiento).

        Orden de trabajo:
        1. sql_list_environments: quién eres y qué conexiones hay. Cada herramienta pide la conexión por id o por nombre.
        2. sql_search_knowledge antes de tocar la base viva: puede que la tabla ya esté documentada o que ya exista una consulta que sirve.
        3. sql_describe_table o sql_query para leer. Solo SELECT o WITH, una sentencia, sin USE: la base va en el parámetro database.
        4. Lo que descubras de una tabla, procedimiento o proceso de negocio se guarda con sql_record_knowledge.
        5. Prohibido modificar la base desde aquí: el MCP solo lee con la credencial de solo lectura y sql_query devuelve error si el SQL trae INSERT, UPDATE, DELETE, MERGE, DDL, EXEC, SELECT INTO u otra escritura. Toda modificación pasa por el buzón: sql_queue_add, y una persona la ejecuta en Configuración → SQL. El SQL empieza con USE <base>;, es idempotente, incluye el SELECT de ensayo y trae rollback (o el motivo de no tenerlo). No intentes rodear la restricción por otra vía.

        Alcance: la bandeja, las consultas aprendidas y el historial son del perfil de la API key; el conocimiento de las bases es compartido por todos.
        Artricenter_Produccion y Artricenter_ProduccionDev están en compatibility_level 100: sin CREATE OR ALTER, sin STRING_AGG; usa TRY_CAST.
        """;
}
