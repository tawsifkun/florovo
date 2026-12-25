# The site's own addresses

| Address | What it is |
|---|---|
| `newyear.florovo.me` | The New Year town |
| `easter.florovo.me` | The Easter garden |
| `florovo.me` | The short name to say aloud. It leads to the town until January 15, 2027, then to the garden. |

If `.me` isn't possible, take `florovo.app` instead. Everything below works the same with any domain.

## On the day

1. **Get the domain.** Open [education.github.com/pack](https://education.github.com/pack), find Namecheap and claim the free `.me` for one year. If Namecheap doesn't accept your school email, use the Name.com offer for `florovo.app`.
2. **Add it to Cloudflare.** In the [dashboard](https://dash.cloudflare.com) go to **Domains**, then **Onboard a domain**. Type `florovo.me` and choose the Free plan. If it finds any DNS records, delete them: they belong to the seller's placeholder page and would be in the way.
3. **Point the name servers.** Cloudflare shows two names. At Namecheap: **Domain List**, **Manage**, **Nameservers**, **Custom DNS**, paste both, green tick. If DNSSEC is on there, turn it off first. Then wait until Cloudflare says **Active**. It can take up to a day, so do this part early.
4. **Fill in the setting.** In `wrangler.jsonc` write `"ROOT_DOMAIN": "florovo.me"`, then run `npm run deploy`.
5. **Connect the addresses.** In Cloudflare: **Workers & Pages**, **florovo**, **Settings**, **Domains & Routes**, **Add**, **Custom Domain**. Do it four times: `newyear.florovo.me`, `easter.florovo.me`, `florovo.me` and `www.florovo.me`. Cloudflare makes the DNS records and certificates by itself.

Do step 4 before step 5. Otherwise the town's address shows the garden for a while.

## Did it work?

- `florovo.me` opens the snowy town, and the address bar says `newyear.florovo.me/newyear`.
- `easter.florovo.me` opens the garden.
- Make a town, close the page and open `florovo.me` again. **Go to my town** is there.
- Open the town's link on another phone, and send the link to yourself on WhatsApp. The preview shows the town's name.

If something is wrong, make `ROOT_DOMAIN` empty and deploy again. Then every address works the old way, with the town at `/newyear`.

## Good to know

- **Renew before December 28, 2027.** The free year ends about three days before the time capsules open on December 31, 2027. Renewing `.me` costs roughly $19 to $24. Check the price at Namecheap.
- **Start sharing links after the domain works.** A browser remembers its town only at the address where it was made. Towns made on the old `workers.dev` address keep working there, so leave that address on.
- **Next New Year** the short name changes by itself on December 1, once the new year's date is set in `shared/newyear.ts`.
