import ExpoModulesCore
import Foundation
import Network

public final class CocinaLanNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CocinaLanNative")

    AsyncFunction("startHostServer") { (port: Int) -> [String: Any] in
      let safePort = (port >= 1024 && port <= 65535) ? port : 8787
      let ip = Self.getPrimaryIPv4()
      return [
        "ok": false,
        "running": false,
        "port": safePort,
        "ipAddress": ip,
        "urls": ["ws://\(ip):\(safePort)"],
        "clientsCount": 0,
        "error": "iOS suspende servidores en segundo plano. Usa una tablet/celular Android como Anfitrión y conecta tus iPhone/iPad por QR."
      ]
    }

    AsyncFunction("stopHostServer") { () -> [String: Any] in
      return ["ok": true, "running": false]
    }

    AsyncFunction("getHostStatus") { () -> [String: Any] in
      let ip = Self.getPrimaryIPv4()
      return [
        "running": false,
        "port": 8787,
        "ipAddress": ip,
        "urls": ["ws://\(ip):8787"],
        "clientsCount": 0
      ]
    }

    AsyncFunction("sendTcpRaw") { (host: String, port: Int, payloadBase64: String, timeoutMs: Int, promise: Promise) in
      let cleanHost = host.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !cleanHost.isEmpty, let nwPort = NWEndpoint.Port(rawValue: UInt16(clamping: port)) else {
        promise.resolve(["ok": false, "error": "IP o puerto inválido."])
        return
      }
      guard let data = Data(base64Encoded: payloadBase64) else {
        promise.resolve(["ok": false, "error": "Payload ESC/POS inválido."])
        return
      }

      let queue = DispatchQueue(label: "cocina.tcp.send.\(UUID().uuidString)")
      let connection = NWConnection(host: NWEndpoint.Host(cleanHost), port: nwPort, using: .tcp)
      let lock = NSLock()
      var settled = false

      let finish: ([String: Any]) -> Void = { result in
        lock.lock()
        let alreadySettled = settled
        settled = true
        lock.unlock()
        if !alreadySettled {
          connection.cancel()
          promise.resolve(result)
        }
      }

      let timeoutSec = Double(max(500, min(10000, timeoutMs))) / 1000.0
      queue.asyncAfter(deadline: .now() + timeoutSec) {
        finish(["ok": false, "error": "Tiempo de espera agotado al conectar con \(cleanHost):\(port)."])
      }

      connection.stateUpdateHandler = { state in
        switch state {
        case .ready:
          connection.send(content: data, completion: .contentProcessed { sendErr in
            if let sendErr = sendErr {
              finish(["ok": false, "error": sendErr.localizedDescription])
            } else {
              finish(["ok": true, "bytesSent": data.count])
            }
          })
        case .failed(let err):
          finish(["ok": false, "error": err.localizedDescription])
        default:
          break
        }
      }

      connection.start(queue: queue)
    }

    AsyncFunction("discoverTcpPrinters") { (port: Int, timeoutMs: Int, promise: Promise) in
      let safePort = (port >= 1 && port <= 65535) ? port : 9100
      guard let nwPort = NWEndpoint.Port(rawValue: UInt16(safePort)) else {
        promise.resolve(["ok": false, "port": safePort, "scannedSubnets": [], "printers": [], "error": "Puerto inválido."])
        return
      }
      let prefixes = Self.getPrivatePrefixes()
      if prefixes.isEmpty {
        promise.resolve(["ok": true, "port": safePort, "scannedSubnets": [], "printers": []])
        return
      }

      DispatchQueue.global(qos: .userInitiated).async {
        let timeoutSec = Double(max(120, min(1000, timeoutMs))) / 1000.0
        let group = DispatchGroup()
        let semaphore = DispatchSemaphore(value: 32)
        let resultsLock = NSLock()
        var found: [[String: Any]] = []

        for prefix in prefixes {
          for octet in 1...254 {
            let ip = "\(prefix).\(octet)"
            semaphore.wait()
            group.enter()
            let probeQueue = DispatchQueue(label: "cocina.probe.\(ip)")
            let conn = NWConnection(host: NWEndpoint.Host(ip), port: nwPort, using: .tcp)
            let start = Date()
            let probeLock = NSLock()
            var done = false

            let complete: (Bool) -> Void = { ok in
              probeLock.lock()
              let already = done
              done = true
              probeLock.unlock()
              if !already {
                conn.cancel()
                if ok {
                  let ms = max(1, Int(Date().timeIntervalSince(start) * 1000))
                  resultsLock.lock()
                  found.append(["address": ip, "port": safePort, "latencyMs": ms])
                  resultsLock.unlock()
                }
                semaphore.signal()
                group.leave()
              }
            }

            probeQueue.asyncAfter(deadline: .now() + timeoutSec) {
              complete(false)
            }
            conn.stateUpdateHandler = { state in
              switch state {
              case .ready:
                complete(true)
              case .failed(_), .cancelled:
                complete(false)
              default:
                break
              }
            }
            conn.start(queue: probeQueue)
          }
        }

        group.wait()
        found.sort { ($0["address"] as? String ?? "") < ($1["address"] as? String ?? "") }
        promise.resolve([
          "ok": true,
          "port": safePort,
          "scannedSubnets": prefixes.map { "\($0).0/24" },
          "printers": found
        ])
      }
    }

    AsyncFunction("listPairedBluetoothPrinters") { () -> [String: Any] in
      return [
        "ok": false,
        "devices": [],
        "error": "En iOS usa impresoras Wi-Fi/LAN (:9100) o imprime a través de una tablet Android Anfitrión."
      ]
    }

    AsyncFunction("sendBluetoothRaw") { (_: String, _: String) -> [String: Any] in
      return [
        "ok": false,
        "error": "Bluetooth SPP clásico no está disponible en iOS. Usa red LAN (:9100) o Anfitrión Android."
      ]
    }
  }

  private static func getPrivateIPv4List() -> [String] {
    var result: [String] = []
    var ifaddr: UnsafeMutablePointer<ifaddrs>?
    guard getifaddrs(&ifaddr) == 0, let firstAddr = ifaddr else {
      return result
    }
    defer { freeifaddrs(ifaddr) }

    for ptr in sequence(first: firstAddr, next: { $0.pointee.ifa_next }) {
      let addr = ptr.pointee
      guard let sa = addr.ifa_addr, sa.pointee.sa_family == UInt8(AF_INET) else { continue }
      let name = String(cString: addr.ifa_name)
      if !name.hasPrefix("en") { continue }
      var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
      getnameinfo(sa, socklen_t(sa.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST)
      let ip = String(cString: host)
      if ip.hasPrefix("192.168.") || ip.hasPrefix("10.") || ip.hasPrefix("172.") {
        result.append(ip)
      }
    }
    return Array(Set(result))
  }

  private static func getPrimaryIPv4() -> String {
    return getPrivateIPv4List().first ?? "127.0.0.1"
  }

  private static func getPrivatePrefixes() -> [String] {
    let prefixes = getPrivateIPv4List().compactMap { ip -> String? in
      let parts = ip.split(separator: ".")
      guard parts.count == 4 else { return nil }
      return "\(parts[0]).\(parts[1]).\(parts[2])"
    }
    return Array(Set(prefixes)).prefix(3).map { $0 }
  }
}
