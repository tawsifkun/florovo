/**
 * What the addresses people share begin with. At the town's own address the /newyear in front is left out, because
 * worker/index.ts puts it back: newyear.florovo.me/t/maya-pk5ks is shorter to read and to type.
 */
const start = location.origin + (document.documentElement.dataset.easter ? '' : '/newyear')

export const townLink = (id: string) => `${start}/t/${id}`
/** Where codes are typed in, without the https. */
export const visitPage = `${start}/visit`.replace(/^https?:\/\//, '')
