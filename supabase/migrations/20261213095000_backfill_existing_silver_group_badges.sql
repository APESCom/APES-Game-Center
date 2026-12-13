
update public.apes_special_group_roles
set badge_key = case
  when crown_tier = 'silver' then 'group_silver'
  else 'group_red'
end
where badge_key = 'group_red' and crown_tier = 'silver';
