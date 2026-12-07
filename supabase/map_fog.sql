-- Apply after map_lighting.sql. Each character/floor uses one 150-byte exploration bitmap.
create table ledger_private.map_fog (
  floor_id uuid not null references ledger_private.scene_floors on delete cascade,
  owner_id uuid not null, sheet_id text not null,
  enabled boolean not null, explored bit(1200) not null,
  revision integer not null, last_command uuid not null, last_edit jsonb not null,
  primary key(floor_id,owner_id,sheet_id),
  foreign key(owner_id,sheet_id) references public.ledger_campaign_sheets(user_id,character_id) on delete cascade
);
alter table ledger_private.map_fog enable row level security;
revoke all on ledger_private.map_fog from public,anon,authenticated;

create function public.ledger_dm_fog(p_campaign uuid,p_floor uuid,p_owner uuid,p_sheet text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('enabled',coalesce(v.enabled,false),'explored',coalesce(v.explored,B'0'::bit(1200))::text,
    'revision',coalesce(v.revision,0))
  from ledger_private.scene_floors f join ledger_private.scenes s on s.id=f.scene_id
  join public.ledger_campaigns c on c.id=s.campaign_id join public.ledger_campaign_sheets m on m.campaign_id=c.id
  left join ledger_private.map_fog v on v.floor_id=f.id and (v.owner_id,v.sheet_id)=(m.user_id,m.character_id)
  where f.id=p_floor and c.id=p_campaign and c.dm_id=auth.uid() and m.user_id=p_owner and m.character_id=p_sheet
$$;
create function public.ledger_edit_fog(p_campaign uuid,p_floor uuid,p_owner uuid,p_sheet text,p_revision integer,
  p_command uuid,p_action text,p_x integer,p_y integer,p_width integer,p_height integer) returns void
language plpgsql security definer set search_path='' as $$
declare
  prior ledger_private.map_fog%rowtype; mask bit(1200); active boolean;
  edit jsonb:=jsonb_build_array(p_action,p_x,p_y,p_width,p_height);
begin
  perform 1 from public.ledger_campaigns where id=p_campaign and dm_id=auth.uid() for update;
  if not found or public.ledger_dm_fog(p_campaign,p_floor,p_owner,p_sheet) is null then raise exception 'Fog settings unavailable.'; end if;
  if p_command is null or p_revision is null or p_action is null or p_action not in ('enable','disable','reveal','conceal')
    then raise exception 'Invalid fog change.'; end if;
  if p_action in ('reveal','conceal') and (p_x is null or p_y is null or p_width is null or p_height is null or
    p_x not between 0 and 39 or p_y not between 0 and 29 or p_width not between 1 and 40 or p_height not between 1 and 30 or
    p_width>40-p_x or p_height>30-p_y) then raise exception 'Rectangle is outside the floor.'; end if;
  select * into prior from ledger_private.map_fog where floor_id=p_floor and owner_id=p_owner and sheet_id=p_sheet;
  if prior.last_command=p_command and prior.last_edit=edit and prior.revision=p_revision+1 then return; end if;
  if coalesce(prior.revision,0)<>p_revision or prior.last_command=p_command then raise exception 'Fog changed. Reload the floor mask.'; end if;
  mask:=coalesce(prior.explored,B'0'::bit(1200));
  active:=case p_action when 'disable' then false when 'enable' then true else coalesce(prior.enabled,false) end;
  if p_action in ('reveal','conceal') then
    for row_no in p_y..(p_y+p_height-1) loop
      for col_no in p_x..(p_x+p_width-1) loop
        mask:=set_bit(mask,row_no*40+col_no,(p_action='reveal')::integer);
      end loop;
    end loop;
  end if;
  insert into ledger_private.map_fog values(p_floor,p_owner,p_sheet,active,mask,p_revision+1,p_command,edit)
    on conflict(floor_id,owner_id,sheet_id) do update set enabled=excluded.enabled,explored=excluded.explored,
      revision=excluded.revision,last_command=excluded.last_command,last_edit=excluded.last_edit;
  if (active is distinct from coalesce(prior.enabled,false) or (active and mask is distinct from prior.explored)) and
    exists(select from ledger_private.map_publications where floor_id=p_floor and published) then
    update public.ledger_campaigns set revision=revision+1 where id=p_campaign;
  end if;
end $$;

create function ledger_private.viewer_fog(campaign uuid,sheet text,map uuid) returns bit varying
language sql stable set search_path='' as $$
  select v.explored from ledger_private.map_publications p join ledger_private.map_fog v on v.floor_id=p.floor_id
  join public.ledger_campaign_sheets m on (m.user_id,m.character_id)=(v.owner_id,v.sheet_id) and m.campaign_id=p.campaign_id
  where p.campaign_id=campaign and p.public_id=map and p.published and v.enabled and v.owner_id=auth.uid() and v.sheet_id=sheet
$$;

create function ledger_private.fog_contains_shape(mask bit varying,shape jsonb) returns boolean
language plpgsql immutable strict set search_path='' as $$
declare x0 integer; y0 integer; x1 integer; y1 integer; first_col integer; ncols integer;
begin
  if shape ? 'points' then
    select min((pt->>0)::int),min((pt->>1)::int),max((pt->>0)::int),max((pt->>1)::int)
      into x0,y0,x1,y1 from jsonb_array_elements(shape->'points') pt;
  else
    x0:=(shape->>'x')::int;y0:=(shape->>'y')::int;x1:=x0+(shape->>'width')::int;y1:=y0+(shape->>'depth')::int;
  end if;
  -- Require the entire bounding rectangle. A partially explored outline must not disclose its other vertices.
  first_col:=least(39,x0/5);
  ncols:=least(39,greatest(x0,x1-1)/5)-first_col+1;
  for r in least(29,y0/5)..least(29,greatest(y0,y1-1)/5) loop
    if position(B'0' in substring(mask from r*40+first_col+1 for ncols))>0 then return false; end if;
  end loop;
  return true;
end $$;

alter function public.ledger_player_map(uuid,text,uuid) set schema ledger_private;
revoke all on function ledger_private.ledger_player_map(uuid,text,uuid) from public,anon,authenticated;
create function public.ledger_player_map(p_campaign uuid,p_sheet text,p_map uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare projection jsonb; mask bit varying;
begin
  projection:=ledger_private.ledger_player_map(p_campaign,p_sheet,p_map);
  if projection is null then return null; end if;
  mask:=ledger_private.viewer_fog(p_campaign,p_sheet,p_map);
  if mask is null then return projection; end if;
  return projection || jsonb_build_object('fog',mask::text,'actors',(select coalesce(jsonb_agg(a order by ord),'[]')
    from jsonb_array_elements(projection->'actors') with ordinality items(a,ord)
    where get_bit(mask,least(29,(a->>'y')::int/5)*40+least(39,(a->>'x')::int/5))=1
      or exists(select from ledger_private.map_actors own join ledger_private.map_publications p on p.floor_id=own.floor_id
        where own.id=(a->>'id')::uuid and p.public_id=p_map and p.campaign_id=p_campaign and
          ((own.owner_id=auth.uid() and own.sheet_id=p_sheet) or own.controller_id=auth.uid()))));
end $$;
create or replace function public.ledger_player_map_geometry(p_campaign uuid,p_sheet text,p_map uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with access as materialized (
    select p.floor_id,ledger_private.viewer_fog(p_campaign,p_sheet,p_map) as mask from ledger_private.map_publications p
    join public.ledger_campaign_sheets m on m.campaign_id=p.campaign_id
    where p.campaign_id=p_campaign and p.published and p.public_id=p_map and m.user_id=auth.uid() and m.character_id=p_sheet
  )
  select (select coalesce(jsonb_agg(d.geometry||jsonb_build_object('id',d.public_id) order by d.public_id),'[]')
    from ledger_private.map_geometry_shares d where d.floor_id=p.floor_id and d.geometry is not null
      and (p.mask is null or ledger_private.fog_contains_shape(p.mask,d.geometry))) from access p
$$;
create function public.ledger_player_floor_view(p_campaign uuid,p_sheet text,p_map uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select public.ledger_player_map(p_campaign,p_sheet,p_map) || jsonb_build_object('geometry',
    public.ledger_player_map_geometry(p_campaign,p_sheet,p_map))
$$;
revoke all on function ledger_private.viewer_fog(uuid,text,uuid),ledger_private.fog_contains_shape(bit varying,jsonb)
  from public,anon,authenticated;
revoke all on function public.ledger_dm_fog(uuid,uuid,uuid,text),public.ledger_edit_fog(uuid,uuid,uuid,text,integer,uuid,text,integer,integer,integer,integer),
  public.ledger_player_map(uuid,text,uuid),public.ledger_player_floor_view(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.ledger_dm_fog(uuid,uuid,uuid,text),public.ledger_edit_fog(uuid,uuid,uuid,text,integer,uuid,text,integer,integer,integer,integer),
  public.ledger_player_map(uuid,text,uuid),public.ledger_player_floor_view(uuid,text,uuid) to authenticated;
