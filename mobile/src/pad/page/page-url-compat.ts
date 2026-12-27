/**
 * Page-side source: Orca's page resolves routes against `orca-page://document`, which WebViews before
 * Chrome 130 refuse. Unrepaired, a tab asked of a live page never opens (Retroid ships Chrome 109).
 */
export const PAGE_URL_COMPAT_SOURCE = String.raw`
function repairUrl() {
  var Native = window.URL
  try {
    new Native('/a', 'orca-page://document')
    return
  } catch (refused) {}
  function CompatUrl(url, base) {
    if (base === undefined) return new Native(url)
    try {
      return new Native(url, base)
    } catch (error) {
      var custom = /^[a-z][a-z0-9+.-]*:(\/\/.*)$/i.exec(String(base))
      if (!custom) throw error
      // Only the path and query of such a URL are read, and https parses those alike.
      return new Native(url, 'https:' + custom[1])
    }
  }
  CompatUrl.prototype = Native.prototype
  Object.setPrototypeOf(CompatUrl, Native)
  window.URL = CompatUrl
}
repairUrl()
`
