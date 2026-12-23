-- Older movements have no trustworthy subsystem snapshot. Never backfill from the current design.
alter table project_management.bom_stock_movements
  add column subsystem_id uuid,
  add column subsystem_name text,
  add constraint bom_movement_subsystem_pair check ((subsystem_id is null) = (subsystem_name is null));
