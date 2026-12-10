// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "EdithCore",
    platforms: [
        .iOS(.v17),
        .macOS(.v14)
    ],
    products: [
        .library(name: "EdithCore", targets: ["EdithCore"])
    ],
    targets: [
        .target(name: "EdithCore"),
        .testTarget(
            name: "EdithCoreTests",
            dependencies: ["EdithCore"]
        )
    ]
)
