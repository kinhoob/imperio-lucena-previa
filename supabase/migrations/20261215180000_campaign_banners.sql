alter table public.banners add column dark boolean not null default false;
update public.banners set active=false, sort=sort+2 where id in ('8514b434-9fc8-4a99-93ed-a69f96ebb95c','bb934b40-7131-41e9-91b9-a45fbd886d21','9023ab1d-9822-4d10-ac61-5156255f1a72','4aea64f8-071b-4548-89e8-6718be0d4263');
insert into public.banners(img,tag,title,sub,link,link_label,active,sort,dark) values
('coracao','Império Lucena','R$ 12,90','Seu presente a partir de','#presentes-12-90','Ver presentes',true,0,false),
('riviera-ouro-close','Império Lucena','Rivieras','com preço de atacado','categoria.html?c=riviera','Ver rivieras',true,1,true);
