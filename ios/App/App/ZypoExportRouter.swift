import Foundation

/// Capacitor's default iOS router treats every extensionless URL as an SPA root.
/// Next exports a separate index.html for each route. Returning the root document
/// for /pulse/ during a WebKit reload leaves the visible screen and URL out of sync.
struct ZypoExportRouter {
    var basePath = ""

    func route(for path: String) -> String {
        let segments = path.split(separator: "/")
        guard !segments.isEmpty else { return basePath + "/index.html" }
        guard !segments.contains(where: { $0 == "." || $0 == ".." }) else {
            return basePath + "/index.html"
        }

        // Serve bundled documents before applying the ordinary Capacitor fallback.
        // Next's unbundled dynamic URLs still get the root boot script, which
        // selects the matching exported shell and retains the original URL.
        let index = basePath + "/" + segments.joined(separator: "/") + "/index.html"
        if FileManager.default.fileExists(atPath: index) {
            return index
        }

        let url = URL(fileURLWithPath: path)
        return url.pathExtension.isEmpty ? basePath + "/index.html" : basePath + path
    }
}
