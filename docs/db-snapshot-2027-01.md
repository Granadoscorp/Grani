**1. Tablas y RLS habilitado en `public`:**
| tablename            | rowsecurity |
| -------------------- | ----------- |
| audit_logs           | true        |
| merchants            | true        |
| order_items          | true        |
| order_status_history | true        |
| orders               | true        |
| products             | true        |
| profiles             | true        |
| user_addresses       | true        |
| zones                | true        |



**2. Columnas reales (comparar contra `001_initial_schema.sql`):**
| table_name           | column_name         | data_type                | is_nullable | column_default                                                                    |
| -------------------- | ------------------- | ------------------------ | ----------- | --------------------------------------------------------------------------------- |
| audit_logs           | id                  | uuid                     | NO          | gen_random_uuid()                                                                 |
| audit_logs           | table_name          | text                     | NO          | null                                                                              |
| audit_logs           | record_id           | uuid                     | NO          | null                                                                              |
| audit_logs           | action              | text                     | NO          | null                                                                              |
| audit_logs           | actor_id            | uuid                     | YES         | null                                                                              |
| audit_logs           | old_data            | jsonb                    | YES         | null                                                                              |
| audit_logs           | new_data            | jsonb                    | YES         | null                                                                              |
| audit_logs           | created_at          | timestamp with time zone | NO          | now()                                                                             |
| merchants            | id                  | uuid                     | NO          | gen_random_uuid()                                                                 |
| merchants            | owner_id            | uuid                     | NO          | null                                                                              |
| merchants            | zone_id             | uuid                     | NO          | null                                                                              |
| merchants            | name                | text                     | NO          | null                                                                              |
| merchants            | category            | text                     | NO          | null                                                                              |
| merchants            | address             | text                     | NO          | null                                                                              |
| merchants            | landmark            | text                     | YES         | null                                                                              |
| merchants            | phone               | text                     | NO          | null                                                                              |
| merchants            | commission_rate     | numeric                  | NO          | 12.00                                                                             |
| merchants            | is_open             | boolean                  | NO          | true                                                                              |
| merchants            | is_active           | boolean                  | NO          | true                                                                              |
| merchants            | created_at          | timestamp with time zone | NO          | now()                                                                             |
| merchants            | updated_at          | timestamp with time zone | NO          | now()                                                                             |
| merchants            | logo_url            | text                     | YES         | null                                                                              |
| merchants            | banner_url          | text                     | YES         | null                                                                              |
| order_items          | id                  | uuid                     | NO          | gen_random_uuid()                                                                 |
| order_items          | order_id            | uuid                     | NO          | null                                                                              |
| order_items          | product_id          | uuid                     | NO          | null                                                                              |
| order_items          | product_name        | text                     | NO          | null                                                                              |
| order_items          | unit_price          | integer                  | NO          | null                                                                              |
| order_items          | quantity            | integer                  | NO          | null                                                                              |
| order_items          | subtotal            | integer                  | NO          | null                                                                              |
| order_status_history | id                  | uuid                     | NO          | gen_random_uuid()                                                                 |
| order_status_history | order_id            | uuid                     | NO          | null                                                                              |
| order_status_history | old_status          | USER-DEFINED             | YES         | null                                                                              |
| order_status_history | new_status          | USER-DEFINED             | NO          | null                                                                              |
| order_status_history | changed_by          | uuid                     | YES         | null                                                                              |
| order_status_history | created_at          | timestamp with time zone | NO          | now()                                                                             |
| orders               | id                  | uuid                     | NO          | gen_random_uuid()                                                                 |
| orders               | order_code          | text                     | NO          | upper("substring"(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 8)) |
| orders               | customer_id         | uuid                     | NO          | null                                                                              |
| orders               | merchant_id         | uuid                     | NO          | null                                                                              |
| orders               | driver_id           | uuid                     | YES         | null                                                                              |
| orders               | zone_id             | uuid                     | NO          | null                                                                              |
| orders               | status              | USER-DEFINED             | NO          | 'pending'::order_status                                                           |
| orders               | payment_method      | USER-DEFINED             | NO          | 'cash'::payment_method                                                            |
| orders               | payment_verified    | boolean                  | NO          | false                                                                             |
| orders               | payment_verified_by | uuid                     | YES         | null                                                                              |
| orders               | payment_verified_at | timestamp with time zone | YES         | null                                                                              |
| orders               | delivery_address    | text                     | NO          | null                                                                              |
| orders               | delivery_landmark   | text                     | NO          | null                                                                              |
| orders               | customer_notes      | text                     | YES         | null                                                                              |
| orders               | subtotal            | integer                  | NO          | null                                                                              |
| orders               | delivery_fee        | integer                  | NO          | null                                                                              |
| orders               | merchant_commission | integer                  | NO          | 0                                                                                 |
| orders               | total_amount        | integer                  | NO          | null                                                                              |
| orders               | created_at          | timestamp with time zone | NO          | now()                                                                             |
| orders               | updated_at          | timestamp with time zone | NO          | now()                                                                             |
| products             | id                  | uuid                     | NO          | gen_random_uuid()                                                                 |
| products             | merchant_id         | uuid                     | NO          | null                                                                              |
| products             | name                | text                     | NO          | null                                                                              |
| products             | description         | text                     | YES         | null                                                                              |
| products             | price               | integer                  | NO          | null                                                                              |
| products             | image_url           | text                     | YES         | null                                                                              |
| products             | is_available        | boolean                  | NO          | true                                                                              |
| products             | created_at          | timestamp with time zone | NO          | now()                                                                             |
| products             | updated_at          | timestamp with time zone | NO          | now()                                                                             |
| products             | category            | text                     | NO          | 'General'::text                                                                   |
| products             | compare_at_price    | integer                  | YES         | null                                                                              |
| profiles             | id                  | uuid                     | NO          | null                                                                              |
| profiles             | role                | USER-DEFINED             | NO          | 'customer'::user_role                                                             |
| profiles             | full_name           | text                     | NO          | null                                                                              |
| profiles             | phone               | text                     | YES         | null                                                                              |
| profiles             | zone_id             | uuid                     | YES         | null                                                                              |
| profiles             | is_active           | boolean                  | NO          | true                                                                              |
| profiles             | created_at          | timestamp with time zone | NO          | now()                                                                             |
| profiles             | updated_at          | timestamp with time zone | NO          | now()                                                                             |
| profiles             | avatar_url          | text                     | YES         | null                                                                              |
| user_addresses       | id                  | uuid                     | NO          | gen_random_uuid()                                                                 |
| user_addresses       | user_id             | uuid                     | NO          | null                                                                              |
| user_addresses       | label               | text                     | NO          | null                                                                              |
| user_addresses       | address             | text                     | NO          | null                                                                              |
| user_addresses       | landmark            | text                     | YES         | null                                                                              |
| user_addresses       | lat                 | double precision         | YES         | null                                                                              |
| user_addresses       | lng                 | double precision         | YES         | null                                                                              |
| user_addresses       | is_default          | boolean                  | NO          | false                                                                             |
| user_addresses       | created_at          | timestamp with time zone | NO          | now()                                                                             |
| zones                | id                  | uuid                     | NO          | gen_random_uuid()                                                                 |
| zones                | name                | text                     | NO          | null                                                                              |
| zones                | slug                | text                     | NO          | null                                                                              |
| zones                | base_delivery_fee   | integer                  | NO          | null                                                                              |
| zones                | is_active           | boolean                  | NO          | true                                                                              |
| zones                | created_at          | timestamp with time zone | NO          | now()                                                                             |



**3. Políticas RLS de `public`:**

| tablename            | policyname               | cmd    | roles           | qual                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | with_check                              |
| -------------------- | ------------------------ | ------ | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| audit_logs           | audit_admin_select       | SELECT | {public}        | is_admin()                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | null                                    |
| merchants            | merchants_owner_update   | UPDATE | {public}        | ((owner_id = auth.uid()) OR is_admin())                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | ((owner_id = auth.uid()) OR is_admin()) |
| merchants            | merchants_read_active    | SELECT | {public}        | ((is_active = true) OR (owner_id = auth.uid()) OR is_admin())                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | null                                    |
| order_items          | order_items_select       | SELECT | {public}        | (EXISTS ( SELECT 1<br>   FROM orders o<br>  WHERE ((o.id = order_items.order_id) AND ((o.customer_id = auth.uid()) OR (o.driver_id = auth.uid()) OR is_admin() OR (EXISTS ( SELECT 1<br>           FROM merchants m<br>          WHERE ((m.id = o.merchant_id) AND (m.owner_id = auth.uid()))))))))                                                                                                                                                                                                                                                  | null                                    |
| order_status_history | order_history_select     | SELECT | {public}        | (EXISTS ( SELECT 1<br>   FROM orders o<br>  WHERE ((o.id = order_status_history.order_id) AND ((o.customer_id = auth.uid()) OR (o.driver_id = auth.uid()) OR is_admin() OR (EXISTS ( SELECT 1<br>           FROM merchants m<br>          WHERE ((m.id = o.merchant_id) AND (m.owner_id = auth.uid()))))))))                                                                                                                                                                                                                                         | null                                    |
| orders               | orders_select_authorized | SELECT | {public}        | ((customer_id = auth.uid()) OR ((driver_id = auth.uid()) AND (EXISTS ( SELECT 1<br>   FROM profiles p<br>  WHERE ((p.id = auth.uid()) AND (p.role = 'driver'::user_role) AND (p.is_active = true))))) OR (EXISTS ( SELECT 1<br>   FROM merchants m<br>  WHERE ((m.id = orders.merchant_id) AND (m.owner_id = auth.uid())))) OR ((status = 'ready'::order_status) AND (driver_id IS NULL) AND (EXISTS ( SELECT 1<br>   FROM profiles p<br>  WHERE ((p.id = auth.uid()) AND (p.role = 'driver'::user_role) AND (p.is_active = true))))) OR is_admin()) | null                                    |
| products             | products_owner_all       | ALL    | {public}        | ((EXISTS ( SELECT 1<br>   FROM merchants m<br>  WHERE ((m.id = products.merchant_id) AND (m.owner_id = auth.uid())))) OR is_admin())                                                                                                                                                                                                                                                                                                                                                                                                                 | null                                    |
| products             | products_read_available  | SELECT | {public}        | (((is_available = true) AND (EXISTS ( SELECT 1<br>   FROM merchants m<br>  WHERE ((m.id = products.merchant_id) AND (m.is_active = true) AND (m.is_open = true))))) OR (EXISTS ( SELECT 1<br>   FROM merchants m<br>  WHERE ((m.id = products.merchant_id) AND (m.owner_id = auth.uid())))) OR is_admin())                                                                                                                                                                                                                                           | null                                    |
| profiles             | profiles_admin_update    | UPDATE | {public}        | is_admin()                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | is_admin()                              |
| profiles             | profiles_own_select      | SELECT | {public}        | ((auth.uid() = id) OR is_admin())                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | null                                    |
| profiles             | profiles_own_update      | UPDATE | {public}        | (auth.uid() = id)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | (auth.uid() = id)                       |
| user_addresses       | user_addresses_owner_all | ALL    | {authenticated} | (user_id = auth.uid())                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | (user_id = auth.uid())                  |
| zones                | zones_admin_all          | ALL    | {public}        | is_admin()                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | null                                    |
| zones                | zones_read_all           | SELECT | {public}        | true                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | null                                    |



**4. Buckets de Storage:**
| id              | name            | public | file_size_limit | allowed_mime_types |
| --------------- | --------------- | ------ | --------------- | ------------------ |
| menu-images     | menu-images     | true   | null            | null               |
| merchant-assets | merchant-assets | true   | null            | null               |
| user-avatars    | user-avatars    | true   | null            | null               |



**5. Políticas de Storage:**
| policyname                    | cmd    | roles           | qual                                                                                                                           | with_check                                                                                                                     |
| ----------------------------- | ------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| merchant_storage_delete_owner | DELETE | {authenticated} | ((bucket_id = ANY (ARRAY['merchant-assets'::text, 'menu-images'::text])) AND is_merchant_owner((storage.foldername(name))[1])) | null                                                                                                                           |
| merchant_storage_insert_owner | INSERT | {authenticated} | null                                                                                                                           | ((bucket_id = ANY (ARRAY['merchant-assets'::text, 'menu-images'::text])) AND is_merchant_owner((storage.foldername(name))[1])) |
| merchant_storage_select_owner | SELECT | {authenticated} | ((bucket_id = ANY (ARRAY['merchant-assets'::text, 'menu-images'::text])) AND is_merchant_owner((storage.foldername(name))[1])) | null                                                                                                                           |
| merchant_storage_update_owner | UPDATE | {authenticated} | ((bucket_id = ANY (ARRAY['merchant-assets'::text, 'menu-images'::text])) AND is_merchant_owner((storage.foldername(name))[1])) | ((bucket_id = ANY (ARRAY['merchant-assets'::text, 'menu-images'::text])) AND is_merchant_owner((storage.foldername(name))[1])) |
| user_avatar_delete_own        | DELETE | {authenticated} | ((bucket_id = 'user-avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))                                  | null                                                                                                                           |
| user_avatar_insert_own        | INSERT | {authenticated} | null                                                                                                                           | ((bucket_id = 'user-avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))                                  |
| user_avatar_select_own        | SELECT | {authenticated} | ((bucket_id = 'user-avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))                                  | null                                                                                                                           |
| user_avatar_update_own        | UPDATE | {authenticated} | ((bucket_id = 'user-avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))                                  | ((bucket_id = 'user-avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text))                                  |



**6. Publicación de Realtime y réplica de `orders`:**
| relname | relreplident |
| ------- | ------------ |
| orders  | d            |



**7. Índices existentes en tablas núcleo:**
| tablename      | indexname             | indexdef                                                                            |
| -------------- | --------------------- | ----------------------------------------------------------------------------------- |
| merchants      | merchants_pkey        | CREATE UNIQUE INDEX merchants_pkey ON public.merchants USING btree (id)             |
| order_items    | order_items_pkey      | CREATE UNIQUE INDEX order_items_pkey ON public.order_items USING btree (id)         |
| orders         | orders_order_code_key | CREATE UNIQUE INDEX orders_order_code_key ON public.orders USING btree (order_code) |
| orders         | orders_pkey           | CREATE UNIQUE INDEX orders_pkey ON public.orders USING btree (id)                   |
| products       | products_pkey         | CREATE UNIQUE INDEX products_pkey ON public.products USING btree (id)               |
| profiles       | profiles_pkey         | CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id)               |
| user_addresses | user_addresses_pkey   | CREATE UNIQUE INDEX user_addresses_pkey ON public.user_addresses USING btree (id)   |


**8. Funciones RPC y sus permisos de ejecución:**
| proname                      | args                                                                                                                                         | security_definer | config                          |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------- |
| create_order_secure          | p_merchant_id uuid, p_payment_method payment_method, p_delivery_address text, p_delivery_landmark text, p_customer_notes text, p_items jsonb | true             | ["search_path=public, pg_temp"] |
| driver_update_order_status   | p_order_id uuid, p_new_status order_status                                                                                                   | true             | ["search_path=public, pg_temp"] |
| handle_new_user              |                                                                                                                                              | true             | ["search_path=public, pg_temp"] |
| is_admin                     |                                                                                                                                              | true             | ["search_path=public, pg_temp"] |
| merchant_update_order_status | p_order_id uuid, p_new_status order_status                                                                                                   | true             | ["search_path=public, pg_temp"] |
| verify_order_payment         | p_order_id uuid                                                                                                                              | true             | ["search_path=public, pg_temp"] |


**9. Datos operativos mínimos para la demo (conteos):**
| t         | count |
| --------- | ----- |
| zones     | 3     |
| merchants | 5     |
| products  | 31    |
| profiles  | 4     |
| drivers   | 1     |
| orders    | 6     |