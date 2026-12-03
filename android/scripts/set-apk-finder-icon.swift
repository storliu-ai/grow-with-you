import AppKit

let arguments = CommandLine.arguments
guard arguments.count == 3,
      let icon = NSImage(contentsOfFile: arguments[2]),
      NSWorkspace.shared.setIcon(icon, forFile: arguments[1], options: []) else {
    fputs("Could not set the APK's Finder icon.\n", stderr)
    exit(1)
}
