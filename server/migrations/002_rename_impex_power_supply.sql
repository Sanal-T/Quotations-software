BEGIN;

UPDATE materials
SET name = regexp_replace(name, '^Impex Power Supply\y', 'LED Power Supply', 'i')
WHERE name ~* '^Impex Power Supply\y';

UPDATE custom_materials
SET name = regexp_replace(name, '^Impex Power Supply\y', 'LED Power Supply', 'i')
WHERE name ~* '^Impex Power Supply\y';

-- Rename item labels and dropdown references within stored JSON text.
CREATE FUNCTION pg_temp.rename_power_supply(document text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT regexp_replace(
        document,
        '("(?:name|custom_dropdown_option_name)"[[:space:]]*:[[:space:]]*")Impex Power Supply\y',
        '\1LED Power Supply',
        'gi'
    );
$$;

UPDATE custom_dropdowns
SET options = pg_temp.rename_power_supply(options)
WHERE options IS DISTINCT FROM pg_temp.rename_power_supply(options);

UPDATE presets
SET material_items = pg_temp.rename_power_supply(material_items)
WHERE material_items IS DISTINCT FROM pg_temp.rename_power_supply(material_items);

UPDATE quotations
SET material_items = pg_temp.rename_power_supply(material_items),
    products = pg_temp.rename_power_supply(products),
    quotation_line_items = pg_temp.rename_power_supply(quotation_line_items),
    options = pg_temp.rename_power_supply(options)
WHERE material_items IS DISTINCT FROM pg_temp.rename_power_supply(material_items)
   OR products IS DISTINCT FROM pg_temp.rename_power_supply(products)
   OR quotation_line_items IS DISTINCT FROM pg_temp.rename_power_supply(quotation_line_items)
   OR options IS DISTINCT FROM pg_temp.rename_power_supply(options);

DROP FUNCTION pg_temp.rename_power_supply(text);

COMMIT;
