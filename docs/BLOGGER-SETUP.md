# One-Time Setup: Auto-Post sa Blogger (Phase 2)

> Ito ay **one-time lang** na ginagawa ng IT/admin. Pagkatapos nito, ang staff ay
> pipindot na lang ng **"Publish via Blogger API"** — hindi na kailangang magbukas ng Blogger editor.
>
> Habang hindi pa ito nasesetup, puwede na ang **Copy Blogger HTML** mode (Phase 1) sa mismong system.

## Ano ang kailangan?

1. Ang Google account na may-ari/admin ng Blogger blog ng institute
2. Ang **Blog ID** ng blog
3. Isang **Access Token** mula sa Google (pang-1 oras lang ito — puwedeng i-generate ulit)

---

## Hakbang A — Kunin ang Blog ID

1. Buksan ang Blogger ng institute.
2. Sa address bar, pag naka-open ang isang post o ang dashboard, ang Blog ID ay isang mahabang number.
   Pinakasiguro: buksan ang <https://www.blogger.com> → Settings → sa “Blog ID” ay makikita ito
   sa ilalim ng **Settings → Basic / “Blog ID”** (o sa URL ng edit page).
3. Kopyahin ang number at i-paste sa system: **Blogger Settings → Blog ID**.

## Hakbang B — Kumuha ng Access Token (pinakamadali: OAuth Playground)

1. Buksan ang <https://developers.google.com/oauthplayground>.
2. Sa kanang bahagi (“Select & authorize APIs”), hanapin ang **Blogger API v3** →
   lagyan ng check ang scope na `https://www.googleapis.com/auth/blogger`.
3. Pindutin ang **Authorize APIs** at mag-login sa Google account ng Blogger blog. Payagan ang access.
4. Pindutin ang **Exchange authorization code for tokens**.
5. Kopyahin ang **Access token** (mahabang text na nagsisimula sa `ya29.…`).
6. I-paste sa system: **Blogger Settings → Access Token** → **I-save ang Settings sa Browser**.

> ⏰ **Totoo ito:** ang access token ay nag-e-expire pagkalipas ng ~1 oras.
> Pag nag-expire, ulitin lang ang Hakbang B (mabilis lang, mga 2 minuto).
> Ang permanenteng solusyon (login button sa system gamit ang sariling Google app)
> ay bahagi ng Phase 3 — tingnan ang `PLAN.md`.

## Hakbang C — Subukan

1. Gumawa ng test profile sa system (gamit ang DEMO o totoong student).
2. Lagyan ng check ang **“I-save muna bilang Draft sa Blogger”** para safe ang unang subok.
3. Pindutin ang **🚀 Publish via Blogger API**.
4. Buksan ang Blogger → Posts → dapat may bagong **Draft**. Ayusin kung kailangan, tapos i-publish sa Blogger.

## Kung may error

| Error na makikita | Ibig sabihin | Gagawin |
|---|---|---|
| `401` / `invalid credentials` | Expired na ang token | Ulitin ang Hakbang B |
| `404` / blog not found | Mali ang Blog ID | Kunin ulit ang Blog ID (Hakbang A) |
| `403` | Hindi admin ang Google account na ginamit | Gamitin ang account na may-ari ng blog |
| Walang lumabas sa Blogger | Baka Draft mode ang naka-check | Sa Blogger → Posts → Drafts → Publish |

## Seguridad (mahalaga)

- Ang token ay naka-save **sa browser lang** ng computer na ginamit sa pag-setup.
  Huwag itong i-post sa chat, email, o kahit saan.
- Isa lang dapat ang computer/account na may token — ang opisyal na Blogger admin.
- Kung mawala ang computer, gumawa ng bagong token at huwag nang gamitin ang luma.
