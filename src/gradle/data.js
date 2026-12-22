/* ---------- LEARN data ---------- */
var CONCEPTS=[
{id:'lifecycle',short:'Lifecycle & Wrapper',title:`Build lifecycle and the Gradle Wrapper`,
 body:[
  `Every Gradle invocation runs in three strict phases: Initialization (reads [[settings.gradle.kts]] to decide which subprojects participate), Configuration (evaluates each project's build scripts to assemble the task DAG), and Execution (runs only the tasks needed for the requested targets). Work placed directly in a script body runs during Configuration on EVERY invocation—even [[./gradlew help]] or a single-module build—so keeping Configuration lightweight is the single biggest lever for responsive builds.`,
  `The Gradle Wrapper ([[./gradlew]], [[gradle-wrapper.jar]], and [[gradle/wrapper/gradle-wrapper.properties]]) pins the exact Gradle version and SHA-256 checksum inside the repository. Developers and CI agents never need a globally installed Gradle; the first run downloads and caches the pinned distribution automatically, eliminating "works on my Gradle 8.4, fails on CI's 8.10" drift.`],
 analogy:`Think of Initialization as taking attendance, Configuration as drawing the assembly blueprint, and Execution as turning on the factory machines—you never want to weld steel while drawing the blueprint.`,
 codes:[
  {file:'Instead of: global gradle and eager work during Configuration',lang:'java',code:`// build.gradle.kts — runs heavy I/O on EVERY command, even ./gradlew help
val gitSha = ProcessBuilder("git", "rev-parse", "HEAD")
    .start().inputStream.bufferedReader().readText().trim()
tasks.create("printSha") { doLast { println(gitSha) } }`},
  {file:'Try: pinned Wrapper + lazy Provider evaluated only when needed',lang:'java',code:`// gradle/wrapper/gradle-wrapper.properties pins Gradle 8.10.2 + sha256
// build.gradle.kts — lazy Provider via ValueSource, registered task
val gitSha = providers.exec { commandLine("git", "rev-parse", "HEAD") }
    .standardOutput.asText.map { it.trim() }
tasks.register("printSha") {
    val sha = gitSha
    doLast { println(sha.get()) }
}`}],
 say:`Gradle separates Initialization, Configuration, and Execution; I always commit the Wrapper to pin the binary and keep Configuration free of eager I/O or task creation.`},

{id:'multimodule',short:'Multi-project layout',title:`Multi-project layouts without cross-project coupling`,
 body:[
  `A clean multi-module Java repository declares its subprojects in [[settings.gradle.kts]] (for example [[:bom]], [[:ledger-api]], [[:ledger-domain]], and [[:ledger-app]]) and enforces a directed acyclic dependency graph: [[app]] wires [[domain]], [[domain]] implements [[api]], and [[api]] holds lightweight contracts with minimal dependencies. Splitting by domain and boundary lets Gradle compile and test independent modules in parallel and reuse cached outputs for untouched modules.`,
  `The classic anti-pattern is putting shared configuration inside root [[allprojects {}]] or [[subprojects {}]] blocks. Cross-project configuration creates hidden coupling between the root project and every subproject, prevents Gradle's Project Isolation feature, and makes it impossible to understand a module's build by reading its own [[build.gradle.kts]]. Let each subproject opt into shared conventions explicitly through plugins instead.`],
 analogy:`A well-structured multi-module repo is like a modular kitchen: each station declares what utilities it plugs into, rather than a head chef reaching over to rearrange everyone's pots before cooking starts.`,
 codes:[
  {file:'Instead of: root subprojects {} mutating every module',lang:'java',code:`// root build.gradle.kts — couples every module to root evaluation
subprojects {
    apply(plugin = "java")
    repositories { mavenCentral() }
    dependencies { add("testImplementation", "org.junit.jupiter:junit-jupiter:5.11.0") }
}`},
  {file:'Try: explicit settings.gradle.kts + declarative module build',lang:'java',code:`// settings.gradle.kts
rootProject.name = "acme-ledger"
include(":bom", ":ledger-api", ":ledger-domain", ":ledger-app")

// ledger-domain/build.gradle.kts — self-contained and explicit
plugins { id("acme.java-library") }
dependencies { api(project(":ledger-api")) }`}],
 say:`I structure multi-module repos with clean acyclic boundaries in settings.gradle.kts and avoid allprojects/subprojects blocks so every module stays decoupled and explicit.`},

{id:'conventions',short:'Convention plugins',title:`Convention plugins: build-logic composite builds vs buildSrc`,
 body:[
  `Instead of repeating Java compiler flags, JUnit setup, Checkstyle rules, and publishing metadata across dozens of modules, package shared build logic as precompiled Kotlin DSL convention plugins (such as [[acme.java-common]], [[acme.java-library]], and [[acme.java-app]]). Each subproject applies the exact conventions it needs in its [[plugins {}]] block, keeping module build files short, readable, and consistent.`,
  `Gradle offers two places to host internal convention plugins: [[buildSrc]] or an included composite build (conventionally [[build-logic]] wired via [[pluginManagement { includeBuild("build-logic") }]]). While [[buildSrc]] works automatically, Gradle places it on the buildscript classpath of EVERY subproject—so editing one comment in [[buildSrc]] invalidates task caches across the entire repository. An included [[build-logic]] build can be split into independent plugin modules, uses its own settings file cleanly, and avoids repo-wide cache invalidation.`],
 analogy:`buildSrc is a single master fuse for the whole building—changing one light fixture resets every floor. An included build-logic composite build gives each subsystem its own circuit breaker.`,
 codes:[
  {file:'Instead of: monolithic buildSrc invalidating every subproject',lang:'java',code:`// buildSrc/build.gradle.kts — any edit here busts cache for all 40 modules
plugins { ` + "`kotlin-dsl`" + ` }
dependencies {
    implementation("com.diffplug.spotless:spotless-plugin-gradle:6.25.0")
    implementation("com.github.spotbugs:spotbugs-gradle-plugin:6.0.22")
}`},
  {file:'Try: included build-logic composite build in settings.gradle.kts',lang:'java',code:`// settings.gradle.kts
pluginManagement {
    includeBuild("build-logic")
    repositories { gradlePluginPortal(); mavenCentral() }
}
// build-logic/src/main/kotlin/acme.java-common.gradle.kts
plugins { java }
tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.release = 21
}`}],
 say:`I extract shared build rules into precompiled convention plugins inside an included build-logic build rather than buildSrc, preventing one-line build-logic edits from busting every module's cache.`},

{id:'catalogs',short:'Version catalogs',title:`Centralizing coordinates with Version Catalogs`,
 body:[
  `A Version Catalog ([[gradle/libs.versions.toml]]) gives a multi-module build one canonical place to declare versions, library coordinates, dependency bundles, and plugin IDs. Gradle automatically generates type-safe Kotlin DSL accessors—hyphens and underscores become dots, so [[slf4j-api]] becomes [[libs.slf4j.api]], bundles become [[libs.bundles.testing]], and plugins apply via [[alias(libs.plugins.spotless)]].`,
  `Centralizing versions in TOML stops teams from copy-pasting string coordinates or drifting onto three different minor versions of JUnit or Jackson. Because Gradle treats [[libs.versions.toml]] cleanly as a structured catalog, updating one library version only re-resolves modules that actually reference that alias rather than busting every project's buildscript.`],
 analogy:`A Version Catalog is a restaurant's central ingredient pantry with labeled jars: every chef grabs the exact same olive oil by name instead of buying their own bottle down the street.`,
 codes:[
  {file:'Instead of: raw string coordinates scattered across 35 build files',lang:'java',code:`// ledger-domain/build.gradle.kts
dependencies {
    implementation("org.slf4j:slf4j-api:2.0.13")
    testImplementation("org.junit.jupiter:junit-jupiter:5.10.2") // drifted from 5.11.0
}`},
  {file:'Try: gradle/libs.versions.toml with type-safe bundles',lang:'props',code:`[versions]
slf4j = "2.0.16"
junit = "5.11.3"

[libraries]
slf4j-api = { module = "org.slf4j:slf4j-api", version.ref = "slf4j" }
junit-jupiter = { module = "org.junit.jupiter:junit-jupiter", version.ref = "junit" }

[bundles]
testing = ["junit-jupiter"]`}],
 say:`I declare all dependency coordinates, bundles, and plugin versions in gradle/libs.versions.toml so modules use type-safe accessors and versions never drift across subprojects.`},

{id:'api-impl',short:'api vs implementation',title:`Dependency configurations and preventing ABI leakage`,
 body:[
  `The [[java-library]] plugin separates a module's compile-time contract from its internal mechanics. Dependencies declared with [[implementation]] are available when compiling and running that module, and flow onto consumers' [[runtimeClasspath]], but are hidden from consumers' [[compileClasspath]]. Dependencies declared with [[api]] flow onto BOTH compile and runtime classpaths of downstream consumers—use [[api]] strictly when types from that dependency appear in your module's public method signatures, return types, superclasses, or annotations.`,
  `Two other configurations complete the picture: [[compileOnly]] provides types needed solely at compile time (such as annotation processors' annotations or servlet APIs provided by a container) without bundling them at runtime, while [[runtimeOnly]] supplies implementations needed only at execution time (such as JDBC drivers or SLF4J Logback bindings) so application code cannot accidentally import driver internals.`],
 analogy:`api is the electrical outlet on the wall that appliances plug into; implementation is the copper wiring hidden inside the drywall—you can rewire behind the wall without replacing every toaster.`,
 codes:[
  {file:'Instead of: api everywhere (leaks internals, ruins compile avoidance)',lang:'java',code:`// ledger-domain/build.gradle.kts
dependencies {
    api(project(":ledger-api"))
    api(libs.guava)                 // leaked! :ledger-app can now import Guava
    implementation(libs.postgresql) // app code can accidentally import PG internals
}`},
  {file:'Try: strict ABI separation with api, implementation, runtimeOnly',lang:'java',code:`// ledger-domain/build.gradle.kts
dependencies {
    api(project(":ledger-api"))         // Money appears in public signatures
    implementation(libs.guava)          // internal helper only, hidden from callers
    compileOnly(libs.jspecify)          // nullness annotations, not needed at runtime
    runtimeOnly(libs.postgresql)        // JDBC driver loaded via ServiceLoader at runtime
}`}],
 say:`I default to implementation so internal libraries never leak onto downstream compile classpaths, reserve api strictly for public signatures, and put JDBC drivers or logging backends on runtimeOnly.`},

{id:'resolution',short:'Resolution & BOMs',title:`Dependency resolution, conflict rules, and internal BOMs`,
 body:[
  `When two branches of a transitive dependency graph request different versions of the same artifact, Gradle's default conflict resolution selects the highest version. That works well for single libraries, but breaks down for multi-artifact families like Jackson or Netty: if one library pulls [[jackson-databind:2.17.2]] and another pulls [[jackson-core:2.15.4]], mismatched minor versions can compile cleanly and crash with [[NoSuchMethodError]] in production.`,
  `The clean fix is a Bill of Materials (BOM) built with Gradle's [[java-platform]] plugin. Your internal [[:bom]] module imports upstream BOMs (via [[api(platform(libs.jackson.bom))]]) and declares version [[constraints]] for shared artifacts. Subprojects apply [[implementation(platform(project(":bom")))]] to align every direct and transitive artifact in the family. Prefer [[platform()]] (soft recommendations that still allow deliberate overrides) over [[enforcedPlatform()]] (which overrides even stricter downstream requirements), and use [[./gradlew dependencyInsight]] to verify why any version won.`],
 analogy:`Highest-version-wins is letting every musician tune to the loudest instrument; a BOM is giving the entire orchestra one concert A tuning fork before they play.`,
 codes:[
  {file:'Instead of: brittle transitive excludes and forced versions',lang:'java',code:`// Fragile whack-a-mole across subprojects
dependencies {
    implementation("com.partner:sdk:1.4.0") {
        exclude(group = "com.fasterxml.jackson.core", module = "jackson-core")
    }
}`},
  {file:'Try: internal java-platform BOM aligning entire families',lang:'java',code:`// bom/build.gradle.kts
plugins { ` + "`java-platform`" + ` }
javaPlatform { allowDependencies() }
dependencies {
    api(platform("com.fasterxml.jackson:jackson-bom:2.17.2"))
    constraints {
        api("org.slf4j:slf4j-api:2.0.16")
    }
}`}],
 say:`Because Gradle defaults to highest-version-wins per artifact, I align multi-jar families like Jackson or Netty using a java-platform BOM and inspect graphs with dependencyInsight.`},

{id:'incremental',short:'Incremental builds',title:`Incremental builds, task I/O, and compile avoidance`,
 body:[
  `Gradle avoids repeating work by fingerprinting every task's declared inputs and outputs before execution. When a custom task annotates its properties accurately—[[@Input]], [[@InputFiles]], [[@PathSensitive(PathSensitivity.RELATIVE)]], [[@OutputDirectory]]—Gradle compares the current input snapshot against the previous execution. If nothing changed, Gradle skips the task entirely and marks it [[UP-TO-DATE]].`,
  `For Java compilation, Gradle goes a step further with Compile Avoidance. When module A changes a private method body or internal logic, Gradle compiles A and computes an ABI fingerprint of A's public bytecode signatures. If that ABI hash is unchanged, every downstream module B depending on A stays [[UP-TO-DATE]] without ever starting [[javac]]. Combine this with lazy [[tasks.register]] (Task Configuration Avoidance) so unrequested tasks are neither created nor configured.`],
 analogy:`Incremental checks are like a chef checking whether the soup recipe or ingredients changed before cooking a fresh pot—and compile avoidance notices that changing the pot brand did not change the taste.`,
 codes:[
  {file:'Instead of: undeclared I/O and eager tasks.create',lang:'java',code:`// Always executes — Gradle has no idea what files it reads or writes
tasks.create("genInfo") {
    doLast {
        file("build/info.txt").writeText("v=" + project.version)
    }
}`},
  {file:'Try: typed @Input/@Output properties with tasks.register',lang:'java',code:`abstract class GenInfoTask : DefaultTask() {
    @get:Input abstract val appVersion: Property<String>
    @get:OutputFile abstract val outFile: RegularFileProperty
    @TaskAction fun generate() {
        outFile.get().asFile.writeText("version=" + appVersion.get())
    }
}
tasks.register<GenInfoTask>("genInfo") {
    appVersion.set(project.version.toString())
    outFile.set(layout.buildDirectory.file("generated/info.txt"))
}`}],
 say:`Incremental up-to-date checks and Java compile avoidance skip huge chunks of work, provided custom tasks declare typed inputs/outputs and register lazily with tasks.register.`},

{id:'build-cache',short:'Build cache',title:`Local and Remote Build Cache without cache busting`,
 body:[
  `While [[UP-TO-DATE]] only remembers the last output inside the current workspace's [[build/]] directory, the Build Cache ([[org.gradle.caching=true]]) indexes outputs of [[@CacheableTask]] tasks by a content hash of all normalized inputs, classpath ABIs, JDK toolchain metadata, and task implementation. If you run [[./gradlew clean]] or switch git branches, Gradle restores compiled bytecode and test results straight from cache and marks them [[FROM-CACHE]].`,
  `With a shared HTTP Remote Build Cache, CI builds populate cached outputs ([[isPush = true]]) and every developer workstation pulls them read-only ([[isPush = false]]). The #1 killer of remote cache hit rates is non-determinism: embedding [[Instant.now()]] timestamps into generated files, forgetting [[@PathSensitive(PathSensitivity.RELATIVE)]] (so [[/Users/alice/...]] never matches [[/home/runner/...]]), or writing two tasks into overlapping output directories.`],
 analogy:`UP-TO-DATE is leaving your last answer on your desk; the Remote Build Cache is a shared library where anyone who asks the exact same question gets the verified answer in milliseconds.`,
 codes:[
  {file:'Instead of: absolute paths and timestamps busting every cache key',lang:'java',code:`@CacheableTask
abstract class BuildMetaTask : DefaultTask() {
    @get:InputFiles // defaults to ABSOLUTE path sensitivity!
    abstract val sources: ConfigurableFileCollection
    @TaskAction fun run() {
        out.get().asFile.writeText("builtAt=" + java.time.Instant.now())
    }
}`},
  {file:'Try: relative path normalization and CI-push / dev-pull remote cache',lang:'java',code:`// settings.gradle.kts
buildCache {
    local { isEnabled = true }
    remote<HttpBuildCache> {
        url = uri("https://cache.acme.internal/cache/")
        isPush = System.getenv("CI") == "true" // CI pushes, laptops pull read-only
    }
}`}],
 say:`I enable both local and remote Build Caching with CI as the sole pusher, normalize file inputs with PathSensitivity.RELATIVE, and ban timestamps or overlapping outputs so keys match across machines.`},

{id:'config-cache',short:'Configuration cache',title:`Configuration Cache: caching the task graph itself`,
 body:[
  `The Build Cache accelerates Execution, whereas the Configuration Cache ([[org.gradle.configuration-cache=true]]) accelerates Initialization and Configuration. On the first run, Gradle evaluates all build scripts and serializes the resulting task graph to [[.gradle/configuration-cache]]. On subsequent runs—as long as build scripts, [[libs.versions.toml]], and [[gradle.properties]] did not change—Gradle prints [[Reusing configuration cache]], skips evaluating every [[build.gradle.kts]] file, and jumps straight to task execution.`,
  `Because tasks must serialize cleanly without holding a live [[Project]] object, tasks must never access [[project.*]] inside [[doFirst]] or [[doLast]], never capture [[Project]] references in lambdas, and must read environment variables or external files through [[providers.environmentVariable(...)]] or [[providers.fileContents(...)]] so Gradle knows which inputs invalidate the cached graph.`],
 analogy:`If the Build Cache remembers the finished car parts, the Configuration Cache remembers the entire factory schedule so the foreman does not spend 20 seconds planning every morning.`,
 codes:[
  {file:'Instead of: capturing project inside doLast (fails serialization)',lang:'java',code:`tasks.register("printName") {
    doLast {
        // Fails Configuration Cache: cannot serialize Project
        println("Building " + project.name + " at " + project.layout.buildDirectory.get())
    }
}`},
  {file:'Try: capture lazy values at configuration time via local vals',lang:'java',code:`tasks.register("printName") {
    val moduleName = project.name
    val buildDir = layout.buildDirectory
    doLast {
        println("Building " + moduleName + " at " + buildDir.get())
    }
}`}],
 say:`Configuration Cache skips build script evaluation by serializing the task graph; keeping it green means passing Providers and plain values into task actions instead of referencing Project at execution time.`},

{id:'toolchains',short:'Java toolchains',title:`Java Toolchains: decoupling the daemon from project JDKs`,
 body:[
  `Historically, Gradle compiled and tested projects using whichever JDK happened to launch the Gradle Daemon ([[JAVA_HOME]]). Setting [[sourceCompatibility = JavaVersion.VERSION_21]] without a toolchain merely tells a local JDK 17 compiler to target 21—which immediately fails—or lets a JDK 22 compiler accidentally accept JDK 22 standard library methods not present on JDK 21 in production.`,
  `Java Toolchains solve this cleanly: declaring [[java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }]] instructs Gradle to locate (or auto-download via the Foojay resolver plugin in [[settings.gradle.kts]]) a genuine JDK 21 installation for [[compileJava]], [[javadoc]], [[test]], and [[run]], independent of the JVM running the Gradle Daemon. Even better, the toolchain version becomes part of the Build Cache key so bytecode built on JDK 21 never collides with JDK 17.`],
 analogy:`A Java Toolchain separates the truck that drives to the construction site (Gradle Daemon) from the calibrated torque wrench used on the engine bolts (project JDK).`,
 codes:[
  {file:'Instead of: trusting JAVA_HOME with sourceCompatibility alone',lang:'java',code:`// Breaks on JDK 17 laptops; misses JDK 21 API bounds on JDK 22 laptops
java {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
}`},
  {file:'Try: Foojay auto-provisioning + Java Toolchain in convention plugin',lang:'java',code:`// settings.gradle.kts
plugins { id("org.gradle.toolchains.foojay-resolver-convention") version "0.9.0" }

// build-logic/.../acme.java-common.gradle.kts
java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
        vendor = JvmVendorSpec.ADOPTIUM
    }
}`}],
 say:`I declare Java Toolchains with Foojay auto-provisioning instead of relying on JAVA_HOME, ensuring identical compiler, bytecode, and test JVM versions across every laptop and CI runner.`},

{id:'testing-verify',short:'Test suites & fixtures',title:`JVM Test Suites, parallel forks, and testFixtures`,
 body:[
  `Putting slow Testcontainers or HTTP integration tests in [[src/test]] destroys the developer inner loop: every quick refactor waits minutes for databases to boot. Gradle's built-in [[jvm-test-suite]] plugin lets you declare distinct suites—keeping [[test]] strictly for sub-second unit tests while adding an [[integrationTest]] suite wired into the [[check]] lifecycle task. Each suite gets its own source set, classpath, and independent Build Cache entry.`,
  `Two companion features supercharge multi-module testing: setting [[maxParallelForks]] runs test classes concurrently across CPU cores, and the [[java-test-fixtures]] plugin lets [[ledger-api]] export reusable test builders or fakes via [[src/testFixtures/java]]. Downstream modules consume them via [[testImplementation(testFixtures(project(":ledger-api")))]] without ever leaking test helpers into production JARs.`],
 analogy:`Splitting test suites is like having both a quick smoke alarm and a full annual fire drill—you want instant feedback on every change without skipping deep verification before release.`,
 codes:[
  {file:'Instead of: mixing slow DB tests in src/test and sharing test JARs hackily',lang:'java',code:`// Slows every local ./gradlew test and leaks test helpers
dependencies {
    testImplementation(project(":ledger-api").sourceSets["test"].output)
}`},
  {file:'Try: jvm-test-suite + java-test-fixtures + parallel forks',lang:'java',code:`testing {
    suites {
        val test by getting(JvmTestSuite::class) { useJUnitJupiter() }
        register<JvmTestSuite>("integrationTest") {
            dependencies { implementation(project()) }
            targets.all { testTask.configure { shouldRunAfter(test) } }
        }
    }
}
tasks.named("check") { dependsOn(testing.suites.named("integrationTest")) }`}],
 say:`I separate fast unit tests from integrationTest via jvm-test-suite, run classes with maxParallelForks, and share test builders cleanly across modules using java-test-fixtures.`},

{id:'profiling',short:'Build Scans & profiling',title:`Profiling slow builds with Build Scans before tuning`,
 body:[
  `Guessing why a multi-module build is slow almost always wastes days: teams bump daemon heap or delete plugins while the real bottleneck sits in a 15-second dependency download, an uncacheable custom task, or a serialized integration test hogging the critical path. Running [[./gradlew check --scan]] publishes a Develocity Build Scan (or [[--profile]] for an offline HTML report under [[build/reports/profile]]) that breaks down every millisecond of Initialization, Configuration, Dependency Resolution, and Task Execution.`,
  `When reading a Build Scan, check four views in order: (1) Performance -> Build Cache to see avoidance savings and why tasks missed cache; (2) Performance -> Configuration to spot slow scripts or eager task creation; (3) Timeline sorted by critical path to find long sequential chains; and (4) Memory/GC to verify whether daemon heap pressure is causing stop-the-world pauses.`],
 analogy:`Tuning a slow Gradle build without a Build Scan is like replacing your car's tires before checking whether the parking brake is still pulled up.`,
 codes:[
  {file:'Instead of: blind JVM flag tweaking without measurements',lang:'sh',code:`# Guessing blindly without knowing whether Configuration or Execution is slow
./gradlew clean build -Dorg.gradle.jvmargs="-Xmx12g" --no-daemon`},
  {file:'Try: inspect Build Scan timeline, avoidance savings, and info logs',lang:'sh',code:`# Capture full timeline, cache miss reasons, and configuration breakdown
./gradlew check --scan
# Offline local profile report + why specific tasks re-ran
./gradlew :ledger-domain:compileJava --profile --info`}],
 say:`Before changing JVM flags or refactoring scripts, I capture a Build Scan (--scan) to measure Configuration time, Build Cache hit rate, and the exact execution critical path.`}
];

/* ---------- BUILD data ---------- */
var STEPS=[
{title:`Pin Gradle with the Wrapper and initialize the multi-project tree`,
 what:`Create the multi-module root settings.gradle.kts declaring four subprojects (:bom, :ledger-api, :ledger-domain, :ledger-app) and pin Gradle 8.10.2 with a verified SHA-256 in gradle-wrapper.properties. Predict what ./gradlew projects prints on a fresh CI runner with no global Gradle installed.`,
 files:[
  {name:`settings.gradle.kts`,lang:`java`,code:`rootProject.name = "acme-ledger"

pluginManagement {
    includeBuild("build-logic")
    repositories {
        gradlePluginPortal()
        mavenCentral()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        mavenCentral()
    }
}

include(":bom", ":ledger-api", ":ledger-domain", ":ledger-app")`},
  {name:`gradle/wrapper/gradle-wrapper.properties`,lang:`props`,code:`distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\://services.gradle.org/distributions/gradle-8.10.2-bin.zip
distributionSha256Sum=31c55713e40233a8303827ceb42ca48a47267a0ad4bab9177123121e71524c26
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists`}],
 hood:`Running ./gradlew executes the Initialization phase first: the Wrapper downloads and verifies Gradle 8.10.2 via its SHA-256 digest, then evaluates settings.gradle.kts to register all four modules and enforce centralized repositories with FAIL_ON_PROJECT_REPOS (preventing any subproject from sneaking in a custom Maven repo).`,
 run:{cmd:`$ ./gradlew projects
Downloading https://services.gradle.org/distributions/gradle-8.10.2-bin.zip
Verified SHA-256 checksum for gradle-8.10.2-bin.zip

> Task :projects

Root project 'acme-ledger'
+--- Project ':bom'
+--- Project ':ledger-api'
+--- Project ':ledger-domain'
\\--- Project ':ledger-app'

BUILD SUCCESSFUL in 2s
1 actionable task: 1 executed`}},

{title:`Centralize versions and bundles in a Version Catalog`,
 what:`Define shared versions, libraries, bundles, and plugins in gradle/libs.versions.toml and configure daemon parallelism and JVM memory defaults in gradle.properties. Predict how Gradle maps hyphenated TOML aliases into Kotlin DSL accessors.`,
 files:[
  {name:`gradle/libs.versions.toml`,lang:`props`,code:`[versions]
jackson = "2.17.2"
slf4j = "2.0.16"
guava = "33.3.1-jre"
junit = "5.11.3"
assertj = "3.26.3"

[libraries]
jackson-bom = { module = "com.fasterxml.jackson:jackson-bom", version.ref = "jackson" }
jackson-databind = { module = "com.fasterxml.jackson.core:jackson-databind" }
slf4j-api = { module = "org.slf4j:slf4j-api", version.ref = "slf4j" }
guava = { module = "com.google.guava:guava", version.ref = "guava" }
junit-jupiter = { module = "org.junit.jupiter:junit-jupiter", version.ref = "junit" }
assertj-core = { module = "org.assertj:assertj-core", version.ref = "assertj" }

[bundles]
testing = ["junit-jupiter", "assertj-core"]`},
  {name:`gradle.properties`,lang:`props`,code:`org.gradle.jvmargs=-Xmx2g -XX:MaxMetaspaceSize=512m -Dfile.encoding=UTF-8
org.gradle.parallel=true
org.gradle.caching=true
org.gradle.configuration-cache=true
org.gradle.configuration-cache.parallel=true
kotlin.code.style=official`}],
 hood:`Gradle automatically loads gradle/libs.versions.toml without extra wiring and generates type-safe accessors (libs.slf4j.api, libs.bundles.testing). Enabling org.gradle.parallel=true lets independent subprojects compile and test simultaneously across CPU cores.`,
 run:{cmd:`$ ./gradlew :ledger-domain:dependencies --configuration compileClasspath
> Task :ledger-domain:dependencies

compileClasspath - Compile classpath for source set 'main'.
+--- project :bom
|    \\--- com.fasterxml.jackson:jackson-bom:2.17.2
+--- project :ledger-api
+--- org.slf4j:slf4j-api:2.0.16
\\--- com.google.guava:guava:33.3.1-jre

BUILD SUCCESSFUL in 1s`}},

{title:`Replace subprojects {} with build-logic convention plugins`,
 what:`Set up an included composite build under build-logic/ with a precompiled Kotlin DSL convention plugin acme.java-common.gradle.kts that standardizes compiler flags, UTF-8 encoding, and JUnit 5 across modules without touching root build.gradle.kts.`,
 files:[
  {name:`build-logic/settings.gradle.kts`,lang:`java`,code:`rootProject.name = "build-logic"

dependencyResolutionManagement {
    repositories {
        gradlePluginPortal()
        mavenCentral()
    }
    versionCatalogs {
        create("libs") {
            from(files("../gradle/libs.versions.toml"))
        }
    }
}`},
  {name:`build-logic/src/main/kotlin/acme.java-common.gradle.kts`,lang:`java`,code:`plugins {
    java
}

tasks.withType<JavaCompile>().configureEach {
    options.encoding = "UTF-8"
    options.compilerArgs.addAll(listOf("-Xlint:all", "-Werror"))
}

tasks.withType<Test>().configureEach {
    useJUnitPlatform()
    maxParallelForks = (Runtime.getRuntime().availableProcessors() / 2).coerceAtLeast(1)
    testLogging {
        events("failed", "skipped")
    }
}`}],
 hood:`By using configureEach instead of all/forEach, Gradle applies compiler and test settings lazily only when a task is actually realized. Hosting the plugin in build-logic/ keeps build conventions modular and avoids the repo-wide cache invalidation triggered by buildSrc.`,
 run:{cmd:`$ ./gradlew :ledger-api:help --task compileJava
> Task :build-logic:compileKotlin UP-TO-DATE
> Task :ledger-api:help

Detailed task information for compileJava
Path: :ledger-api:compileJava
Type: JavaCompile (org.gradle.api.tasks.compile.JavaCompile)
Description: Compiles main Java source.
Group: build

BUILD SUCCESSFUL in 910ms`}},

{title:`Configure Java Toolchains and split library vs app conventions`,
 what:`Add Foojay toolchain auto-provisioning, pin JDK 21 in acme.java-common, and create distinct acme.java-library and acme.java-app convention plugins so libraries expose api/implementation while the runnable app wires mainClass.`,
 files:[
  {name:`build-logic/src/main/kotlin/acme.java-library.gradle.kts`,lang:`java`,code:`plugins {
    id("acme.java-common")
    ` + "`java-library`" + `
    ` + "`java-test-fixtures`" + `
}

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
        vendor = JvmVendorSpec.ADOPTIUM
    }
    withSourcesJar()
}`},
  {name:`build-logic/src/main/kotlin/acme.java-app.gradle.kts`,lang:`java`,code:`plugins {
    id("acme.java-common")
    application
}

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
        vendor = JvmVendorSpec.ADOPTIUM
    }
}

tasks.named<Jar>("jar") {
    isPreserveFileTimestamps = false
    isReproducibleFileOrder = true
}`}],
 hood:`Java Toolchains decouple the JVM running the Gradle Daemon from the JDK used by javac and JUnit forks. Setting isPreserveFileTimestamps = false and isReproducibleFileOrder = true ensures identical JAR digests across machines so downstream cache keys stay stable.`,
 run:{cmd:`$ ./gradlew javaToolchains
> Task :javaToolchains

 + Options
     | Auto-detection:     Enabled
     | Auto-download:      Enabled

 + Adoptium JDK 21.0.5+11
     | Location:           /Users/dev/.gradle/jdks/eclipse_adoptium-21-aarch64-os_x
     | Language Version:   21
     | Vendor:             Eclipse Temurin
     | Is JDK:             true
     | Detected by:        Gradle auto-provisioning

BUILD SUCCESSFUL in 640ms`}},

{title:`Enforce ABI boundaries with api vs implementation`,
 what:`Wire :ledger-api and :ledger-domain so :ledger-domain exposes :ledger-api types via api(...) while keeping Guava private via implementation(...) and PostgreSQL hidden behind runtimeOnly(...). Predict what happens when a private method in :ledger-api changes.`,
 files:[
  {name:`ledger-api/build.gradle.kts`,lang:`java`,code:`plugins {
    id("acme.java-library")
}

dependencies {
    implementation(platform(project(":bom")))
    compileOnly(libs.jspecify)
    testImplementation(libs.bundles.testing)
}`},
  {name:`ledger-domain/build.gradle.kts`,lang:`java`,code:`plugins {
    id("acme.java-library")
}

dependencies {
    implementation(platform(project(":bom")))
    api(project(":ledger-api"))
    implementation(libs.slf4j.api)
    implementation(libs.guava)
    implementation(libs.jackson.databind)
    testImplementation(libs.bundles.testing)
    testImplementation(testFixtures(project(":ledger-api")))
}`}],
 hood:`Because :ledger-domain declares Guava as implementation, Guava stays off :ledger-app's compileClasspath—preventing accidental imports and stopping Guava upgrades from recompiling :ledger-app. When a private helper inside :ledger-api changes, its ABI fingerprint stays identical so :ledger-domain:compileJava is skipped via compile avoidance.`,
 run:{cmd:`$ ./gradlew :ledger-domain:compileJava --info
> Task :ledger-api:compileJava
Input property 'source' file LedgerEntry.java has changed.
> Task :ledger-domain:compileJava UP-TO-DATE
Skipping task ':ledger-domain:compileJava' as it is up-to-date.
Compile avoidance: upstream ABI hash of ledger-api/build/classes unchanged.

BUILD SUCCESSFUL in 780ms
2 actionable tasks: 1 executed, 1 up-to-date`}},

{title:`Align transitive versions across modules with a java-platform BOM`,
 what:`Create the :bom subproject with the java-platform plugin importing jackson-bom and pinning SLF4J, then consume it in :ledger-app so transitive libraries can never pull mismatched Jackson minor versions.`,
 files:[
  {name:`bom/build.gradle.kts`,lang:`java`,code:`plugins {
    ` + "`java-platform`" + `
}

javaPlatform {
    allowDependencies()
}

dependencies {
    api(platform(libs.jackson.bom))
    constraints {
        api(libs.slf4j.api)
        api(libs.guava)
        api(libs.junit.jupiter)
        api(libs.assertj.core)
    }
}`},
  {name:`ledger-app/build.gradle.kts`,lang:`java`,code:`plugins {
    id("acme.java-app")
}

application {
    mainClass.set("com.acme.ledger.app.LedgerApplication")
}

dependencies {
    implementation(platform(project(":bom")))
    implementation(project(":ledger-domain"))
    runtimeOnly("org.postgresql:postgresql:42.7.4")
    runtimeOnly("ch.qos.logback:logback-classic:1.5.12")
    testImplementation(libs.bundles.testing)
}`}],
 hood:`The BOM publishes soft version constraints rather than hard dependencies, so modules only download artifacts they actually use—but whenever any direct or transitive library requests jackson-core or jackson-databind, Gradle aligns the entire Jackson family to 2.17.2.`,
 run:{cmd:`$ ./gradlew :ledger-app:dependencyInsight --dependency jackson-core
> Task :ledger-app:dependencyInsight
com.fasterxml.jackson.core:jackson-core:2.17.2
  Variant compile: ...
   Selection reasons:
      - By constraint: belongs to platform com.fasterxml.jackson:jackson-bom:2.17.2

com.fasterxml.jackson.core:jackson-core:2.15.4 -> 2.17.2
\\--- com.partner:audit-sdk:1.4.0
     \\--- project :ledger-domain

BUILD SUCCESSFUL in 820ms`}},

{title:`Author a cacheable incremental task with proper inputs and outputs`,
 what:`Write a custom @CacheableTask that generates a deterministic build-info.properties resource using typed @Input properties and @OutputDirectory without volatile timestamps, then wire it lazily into processResources.`,
 files:[
  {name:`build-logic/src/main/kotlin/GenerateBuildInfoTask.kt`,lang:`java`,code:`import org.gradle.api.DefaultTask
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.provider.Property
import org.gradle.api.tasks.CacheableTask
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.TaskAction

@CacheableTask
abstract class GenerateBuildInfoTask : DefaultTask() {
    @get:Input abstract val appName: Property<String>
    @get:Input abstract val appVersion: Property<String>
    @get:OutputDirectory abstract val outputDir: DirectoryProperty

    @TaskAction
    fun generate() {
        val out = outputDir.file("META-INF/build-info.properties").get().asFile
        out.parentFile.mkdirs()
        out.writeText("name=\${appName.get()}\\nversion=\${appVersion.get()}\\n")
    }
}`},
  {name:`ledger-app/build.gradle.kts (task registration)`,lang:`java`,code:`val generateBuildInfo = tasks.register<GenerateBuildInfoTask>("generateBuildInfo") {
    appName.set("acme-ledger")
    appVersion.set("1.4.0")
    outputDir.set(layout.buildDirectory.dir("generated/build-info"))
}

sourceSets.named("main") {
    resources.srcDir(generateBuildInfo.map { it.outputDir })
}`}],
 hood:`Wiring resources.srcDir(generateBuildInfo.map { it.outputDir }) establishes an implicit task dependency automatically—you never need a manual dependsOn—and because all inputs are deterministic strings with no clock timestamp, the task is both UP-TO-DATE locally and FROM-CACHE across CI and laptops.`,
 run:{cmd:`$ ./gradlew :ledger-app:generateBuildInfo && ./gradlew :ledger-app:generateBuildInfo
> Task :ledger-app:generateBuildInfo
BUILD SUCCESSFUL in 610ms
1 actionable task: 1 executed

> Task :ledger-app:generateBuildInfo UP-TO-DATE
BUILD SUCCESSFUL in 310ms
1 actionable task: 1 up-to-date`}},

{title:`Enable Local and Remote Build Cache without cache busting`,
 what:`Configure settings.gradle.kts with local caching enabled and an HTTP Remote Build Cache where CI pushes verified artifacts while developer workstations pull read-only. Predict what happens when you run clean followed by test.`,
 files:[
  {name:`settings.gradle.kts (buildCache block)`,lang:`java`,code:`val isCi = System.getenv("CI") == "true"

buildCache {
    local {
        isEnabled = true
        removeUnusedEntriesAfterDays = 14
    }
    remote<HttpBuildCache> {
        url = uri(System.getenv("GRADLE_CACHE_URL") ?: "https://cache.acme.internal/cache/")
        isAllowInsecureProtocol = false
        isPush = isCi
        credentials {
            username = System.getenv("GRADLE_CACHE_USER") ?: "readonly"
            password = System.getenv("GRADLE_CACHE_PASS") ?: ""
        }
    }
}`},
  {name:`build-logic/src/main/kotlin/acme.cache-hygiene.gradle.kts`,lang:`java`,code:`tasks.withType<AbstractArchiveTask>().configureEach {
    isPreserveFileTimestamps = false
    isReproducibleFileOrder = true
}

tasks.withType<Test>().configureEach {
    inputs.property("osFamily", System.getProperty("os.name").lowercase().take(5))
    systemProperty("user.timezone", "UTC")
}`}],
 hood:`Running ./gradlew clean deletes project build/ folders, not the local or remote Build Cache. Normalizing archive timestamps, file ordering, and test timezones guarantees that tasks compute identical cache keys across Linux CI runners and macOS laptops, turning clean builds into sub-2-second FROM-CACHE restores.`,
 run:{cmd:`$ ./gradlew clean :ledger-domain:test --build-cache
> Task :ledger-api:clean
> Task :ledger-domain:clean
> Task :ledger-api:compileJava FROM-CACHE
> Task :ledger-domain:compileJava FROM-CACHE
> Task :ledger-domain:compileTestJava FROM-CACHE
> Task :ledger-domain:test FROM-CACHE

BUILD SUCCESSFUL in 1s
6 actionable tasks: 2 executed, 4 from cache`}},

{title:`Make custom tasks Configuration Cache compatible`,
 what:`Refactor a custom release-notes task so it reads git tags via ValueSource/providers and never captures a Project object inside doLast, allowing Gradle to serialize and reuse the task graph across invocations.`,
 files:[
  {name:`build-logic/src/main/kotlin/acme.release-notes.gradle.kts`,lang:`java`,code:`abstract class WriteNotesTask : DefaultTask() {
    @get:Input abstract val moduleName: Property<String>
    @get:Input abstract val gitBranch: Property<String>
    @get:OutputFile abstract val notesFile: RegularFileProperty

    @TaskAction
    fun writeNotes() {
        notesFile.get().asFile.writeText(
            "module=\${moduleName.get()}\\nbranch=\${gitBranch.get()}\\n"
        )
    }
}

val branchProvider = providers.exec {
    commandLine("git", "rev-parse", "--abbrev-ref", "HEAD")
}.standardOutput.asText.map { it.trim() }

tasks.register<WriteNotesTask>("writeReleaseNotes") {
    moduleName.set(project.name)
    gitBranch.set(branchProvider)
    notesFile.set(layout.buildDirectory.file("reports/release-notes.txt"))
}`}],
 hood:`On the first run, Gradle validates every task's serializable state and stores the graph in .gradle/configuration-cache. On the second run—even after editing Java source files—Gradle prints "Reusing configuration cache", skipping Initialization and Configuration completely.`,
 run:{cmd:`$ ./gradlew :ledger-app:writeReleaseNotes --configuration-cache
Calculating task graph as no cached configuration is available for tasks: :ledger-app:writeReleaseNotes
> Task :ledger-app:writeReleaseNotes
Configuration cache entry stored.
BUILD SUCCESSFUL in 1s

$ ./gradlew :ledger-app:writeReleaseNotes --configuration-cache
Reusing configuration cache.
> Task :ledger-app:writeReleaseNotes UP-TO-DATE
Configuration cache entry reused.
BUILD SUCCESSFUL in 280ms`}},

{title:`Isolate integration tests with JVM Test Suites and profile with Build Scans`,
 what:`Use the jvm-test-suite plugin in :ledger-domain to separate fast unit tests (test) from Testcontainers database tests (integrationTest), wire check to run both, and run CI verification with a Build Scan.`,
 files:[
  {name:`ledger-domain/build.gradle.kts (jvm-test-suite)`,lang:`java`,code:`testing {
    suites {
        val test by getting(JvmTestSuite::class) {
            useJUnitJupiter(libs.versions.junit.get())
        }
        register<JvmTestSuite>("integrationTest") {
            useJUnitJupiter(libs.versions.junit.get())
            dependencies {
                implementation(project())
                implementation(libs.assertj.core)
                implementation("org.testcontainers:postgresql:1.20.4")
            }
            targets.all {
                testTask.configure {
                    shouldRunAfter(test)
                }
            }
        }
    }
}

tasks.named("check") {
    dependsOn(testing.suites.named("integrationTest"))
}`},
  {name:`scripts/ci-verify.sh`,lang:`sh`,code:`#!/usr/bin/env bash
set -euo pipefail

export CI=true
./gradlew check \
  --build-cache \
  --configuration-cache \
  --continue \
  --scan`}],
 hood:`Developers run ./gradlew test for sub-second feedback while CI runs ./gradlew check --scan to execute both unit and integration suites, push verified cache entries, and publish a Build Scan recording task avoidance savings and critical-path timings.`,
 run:{cmd:`$ ./gradlew check --build-cache --configuration-cache --scan
Reusing configuration cache.
> Task :ledger-api:test FROM-CACHE
> Task :ledger-domain:test UP-TO-DATE
> Task :ledger-domain:integrationTest
> Task :ledger-app:test FROM-CACHE
> Task :ledger-app:check

Publishing build scan...
https://scans.gradle.com/s/m7v4p2x9q1
BUILD SUCCESSFUL in 6s
14 actionable tasks: 3 executed, 8 from cache, 3 up-to-date`}}
];

/* ---------- QUIZ data ---------- */
var QUIZ=[
{id:'gradle-q-01',short:`Build lifecycle`,q:`In which Gradle build phase does Gradle evaluate settings.gradle.kts to determine which subprojects belong to the build?`,
 opts:[
  "Initialization phase, before any subproject build scripts run",
  "Configuration phase, right after assembling the task execution DAG",
  "Execution phase, lazily whenever a subproject task is first invoked",
  "Resolution phase, immediately before downloading Maven dependencies"
 ],ans:0,
 exp:`Gradle runs Initialization -> Configuration -> Execution. Initialization evaluates settings.gradle.kts to decide which projects participate before Configuration evaluates their build.gradle.kts files.`},

{id:'gradle-q-02',short:`Gradle Wrapper`,q:`Why should every Java team commit gradlew, gradle-wrapper.jar, and gradle-wrapper.properties (with distributionSha256Sum)?`,
 opts:[
  "It compiles Java source files without needing any JDK installed locally",
  "It caches all Maven Central dependencies inside the git repository itself",
  "It pins and verifies the exact Gradle version across all laptops and CI",
  "It replaces settings.gradle.kts when configuring multi-module project trees"
 ],ans:2,
 exp:`The Wrapper downloads and SHA-256-verifies the exact pinned Gradle binary automatically, preventing version drift between developer machines and CI agents.`},

{id:'gradle-q-03',short:`subprojects {}`,q:`Why does modern Gradle guidance discourage configuring subprojects through root allprojects {} or subprojects {} blocks?`,
 opts:[
  "Kotlin DSL no longer supports the subprojects {} syntax in Gradle 8",
  "It creates hidden cross-project coupling and blocks Project Isolation",
  "It forces every subproject to execute tasks strictly sequentially on one core",
  "It prevents subprojects from reading aliases defined in libs.versions.toml"
 ],ans:1,
 exp:`Cross-project configuration couples every module to the root script, hides where behavior comes from, and breaks Project Isolation. Explicit convention plugins keep each module self-contained.`},

{id:'gradle-q-04',short:`build-logic vs buildSrc`,q:`What is the main advantage of hosting convention plugins in an included build-logic composite build instead of buildSrc?`,
 opts:[
  "build-logic automatically downloads missing JDK toolchains without Foojay",
  "build-logic requires zero Kotlin or Groovy code to define custom task types",
  "build-logic is skipped completely whenever the Remote Build Cache is enabled",
  "Edits to one plugin do not invalidate task caches across unrelated modules"
 ],ans:3,
 exp:`buildSrc is added to the buildscript classpath of every subproject, so any edit invalidates caches repo-wide. An included build-logic build can be modularized so unrelated subprojects keep their cache hits.`},

{id:'gradle-q-05',short:`Version Catalog`,q:`Given slf4j-api = { module = "org.slf4j:slf4j-api", version.ref = "slf4j" } in gradle/libs.versions.toml, how do you reference it in Kotlin DSL?`,
 opts:[
  "dependencies { implementation(catalog[\"slf4j-api\"]) }",
  "dependencies { implementation(libs.slf4j.api) }",
  "dependencies { implementation(libs.versions.slf4j_api) }",
  "dependencies { implementation(platform(\"libs:slf4j-api\")) }"
 ],ans:1,
 exp:`Gradle converts hyphens and underscores in catalog aliases into type-safe dot-separated accessors, so slf4j-api becomes libs.slf4j.api.`},

{id:'gradle-q-06',short:`api vs implementation`,q:`Module :ledger-domain uses Guava internally and never exposes Guava types in public signatures. Which configuration should it use?`,
 opts:[
  "api, so downstream modules inherit Guava on both compile and runtime classpaths",
  "compileOnly, so Guava is stripped out before packaging the application JAR",
  "runtimeOnly, so :ledger-domain compiles against Guava without declaring it",
  "implementation, keeping Guava off downstream consumers' compile classpaths"
 ],ans:3,
 exp:`implementation makes Guava available to :ledger-domain at compile and runtime and to consumers at runtime, while hiding it from consumers' compileClasspath so ABI leakage cannot happen.`},

{id:'gradle-q-07',short:`When to use api`,q:`A public method in :ledger-domain returns Money, a class defined in :ledger-api. Which configuration must :ledger-domain use for :ledger-api?`,
 opts:[
  "api, because Money is part of :ledger-domain's public compile-time ABI",
  "implementation, because Gradle automatically exports project dependencies",
  "compileOnly, because callers already depend on :ledger-api at runtime",
  "testFixturesApi, because Money is shared between unit and integration tests"
 ],ans:0,
 exp:`Any type that appears in a library's public method signatures, return types, superclasses, or annotations is part of its ABI and must be declared with api.`},

{id:'gradle-q-08',short:`runtimeOnly`,q:`Where should a PostgreSQL JDBC driver loaded dynamically via ServiceLoader be declared in :ledger-app?`,
 opts:[
  "api, so upstream library modules can register custom SQL dialects directly",
  "compileOnly, so the driver is present during javac but omitted from the fat JAR",
  "runtimeOnly, so code cannot import driver internals while runtime loads it",
  "annotationProcessor, so Gradle wires the driver during bytecode generation"
 ],ans:2,
 exp:`runtimeOnly keeps implementation-specific drivers (JDBC, Logback bindings) off the compile classpath so code programs against standard JDBC/SLF4J interfaces while bundling the driver at runtime.`},

{id:'gradle-q-09',short:`Conflict resolution`,q:`By default, when one library asks for guava:31.1-jre and another asks for guava:33.3.1-jre, what does Gradle choose?`,
 opts:[
  "The version declared first in the build.gradle.kts dependencies block",
  "Build failure immediately unless failOnVersionConflict() is disabled",
  "The highest version (33.3.1-jre) across the resolved dependency graph",
  "Both JARs simultaneously inside isolated per-module classloaders"
 ],ans:2,
 exp:`Gradle's default conflict resolution picks the highest compatible version (33.3.1-jre), unlike Maven's nearest-definition rule.`},

{id:'gradle-q-10',short:`platform vs enforced`,q:`Why is platform(project(":bom")) generally preferred over enforcedPlatform(project(":bom"))?`,
 opts:[
  "platform aligns versions gently while still allowing higher overrides",
  "enforcedPlatform cannot be combined with gradle/libs.versions.toml files",
  "platform automatically downloads source JARs and Javadocs for every library",
  "enforcedPlatform disables the Build Cache for all downstream compile tasks"
 ],ans:0,
 exp:`platform() applies soft constraints that align families while respecting explicit upgrades if a dependency truly requires a newer version; enforcedPlatform() forces versions even downward, risking binary incompatibility.`},

{id:'gradle-q-11',short:`Compile avoidance`,q:`You edit only the body of a private helper method inside :ledger-api. What happens to :ledger-domain:compileJava on the next build?`,
 opts:[
  "It recompiles all files in :ledger-domain because :ledger-api's JAR changed",
  "It fails with a checksum mismatch unless you run ./gradlew clean first",
  "It re-runs only if org.gradle.parallel=true is turned off in properties",
  "It is skipped as UP-TO-DATE because :ledger-api's ABI hash did not change"
 ],ans:3,
 exp:`Gradle computes an ABI fingerprint of public/protected bytecode signatures. Changing a private method body leaves the ABI identical, so compile avoidance skips downstream compilation.`},

{id:'gradle-q-12',short:`Lazy registration`,q:`Why should build scripts use tasks.register("gen") instead of tasks.create("gen")?`,
 opts:[
  "tasks.create is deprecated and throws a hard compilation error in Kotlin DSL",
  "tasks.register defers task creation until the task is actually needed",
  "tasks.register automatically marks every custom task as @CacheableTask",
  "tasks.create cannot declare @InputFiles or @OutputDirectory annotations"
 ],ans:1,
 exp:`Task Configuration Avoidance via tasks.register ensures Gradle does not create or configure tasks that are not part of the requested execution graph.`},

{id:'gradle-q-13',short:`UP-TO-DATE vs cache`,q:`You run ./gradlew clean and then ./gradlew :ledger-domain:compileJava --build-cache without editing code. What task outcome do you expect?`,
 opts:[
  "UP-TO-DATE, because Gradle ignores clean when --build-cache is passed",
  "NO-SOURCE, because clean deleted both compiled classes and Java sources",
  "Executed normally, because clean wipes both build/ and the Build Cache",
  "FROM-CACHE, because outputs are restored from the local or remote cache"
 ],ans:3,
 exp:`clean only removes project build/ directories, leaving ~/.gradle/caches/build-cache-1 and the remote cache intact. Matching input keys restore outputs as FROM-CACHE.`},

{id:'gradle-q-14',short:`Cache busting`,q:`A @CacheableTask hits 0% in the Remote Build Cache across macOS laptops and Linux CI runners despite identical git commits. What is the likeliest culprit?`,
 opts:[
  "Developers are running the Gradle Daemon with a smaller -Xmx heap than CI",
  "An @InputFiles uses PathSensitivity.ABSOLUTE or embeds timestamps",
  "The remote cache server uses HTTPS instead of plain HTTP for artifact uploads",
  "The task was registered with tasks.register instead of eager tasks.create"
 ],ans:1,
 exp:`Absolute paths (/Users/dev/... vs /home/runner/...) and volatile timestamps produce unique cache keys on every machine. Use @PathSensitive(PathSensitivity.RELATIVE) and deterministic outputs.`},

{id:'gradle-q-15',short:`Remote cache push`,q:`In a typical team setup with a shared HTTP Remote Build Cache, who should have isPush = true?`,
 opts:[
  "Every developer workstation, so local experiments populate the shared cache",
  "Nobody, because Gradle populates HTTP caches directly from Maven Central",
  "Only trusted CI runners, while developer workstations pull read-only",
  "Only the root project, while subprojects remain read-only during builds"
 ],ans:2,
 exp:`Restricting push to clean CI pipelines prevents slow laptop uploads and unreviewed local state from polluting shared cache entries.`},

{id:'gradle-q-16',short:`Configuration Cache`,q:`What does Gradle's Configuration Cache actually save and reuse across invocations?`,
 opts:[
  "The serialized task graph and task configuration state for requested targets",
  "Compiled .class bytecode files and JUnit XML reports inside build/ folders",
  "Downloaded JAR binaries fetched from Maven Central and the Plugin Portal",
  "The compiled Kotlin DSL bytecode of plugins inside the build-logic directory"
 ],ans:0,
 exp:`The Configuration Cache serializes the configured task DAG so subsequent runs skip Initialization and Configuration whenever build scripts and properties have not changed.`},

{id:'gradle-q-17',short:`Config cache safety`,q:`Which snippet breaks Gradle's Configuration Cache?`,
 opts:[
  "tasks.register(\"info\") { doLast { println(project.name) } }",
  "tasks.register(\"info\") { val n = project.name; doLast { println(n) } }",
  "providers.environmentVariable(\"CI\").orElse(\"false\")",
  "tasks.withType<JavaCompile>().configureEach { options.encoding = \"UTF-8\" }"
 ],ans:0,
 exp:`Accessing project.name inside doLast captures the live Project instance at execution time, which cannot be serialized into the Configuration Cache. Capture plain values or Providers at configuration time instead.`},

{id:'gradle-q-18',short:`Java Toolchains`,q:`How does declaring a Java Toolchain differ from setting sourceCompatibility and targetCompatibility alone?`,
 opts:[
  "Toolchains only change the compiler flags without touching the test runner JVM",
  "Toolchains force the Gradle Daemon itself to restart on every single build",
  "Toolchains disable incremental compilation to guarantee cleaner bytecode",
  "Toolchains compile and test with the pinned JDK regardless of JAVA_HOME"
 ],ans:3,
 exp:`sourceCompatibility only passes flags to whatever JDK happens to run Gradle. Toolchains select or provision the actual JDK binary for compileJava, test, and run, matching both bytecode target and standard library APIs.`},

{id:'gradle-q-19',short:`testFixtures`,q:`How should :ledger-api share fake LedgerRepository builders with :ledger-domain's unit tests without polluting production JARs?`,
 opts:[
  "Place the fakes in ledger-api/src/main/java under an internal.testing package",
  "Apply java-test-fixtures in :ledger-api and depend via testFixtures(project(...))",
  "Copy the fake builder classes into every consumer module's src/test/java tree",
  "Declare :ledger-api as a runtimeOnly dependency inside :ledger-domain's build file"
 ],ans:1,
 exp:`The java-test-fixtures plugin compiles src/testFixtures/java into a separate artifact consumed only on test classpaths via testImplementation(testFixtures(project(":ledger-api"))).`},

{id:'gradle-q-20',short:`Build Scans`,q:`Your multi-module CI build suddenly jumped from 3 minutes to 11 minutes. What is the best first step?`,
 opts:[
  "Double org.gradle.jvmargs heap size and disable parallel execution to reduce GC",
  "Add --rerun-tasks and clean before every build to flush stale Gradle daemon state",
  "Capture a Build Scan (--scan) to inspect timeline, cache misses, and config time",
  "Delete ~/.gradle/caches on all CI agents so dependencies download freshly"
 ],ans:2,
 exp:`A Build Scan shows exact task durations, configuration overhead, dependency download latency, and cache miss reasons so you fix the real bottleneck instead of guessing.`}
];

/* ---------- DEBUG data ---------- */
var CASES=[
{id:'gradle-d-01',title:`Even ./gradlew help takes 19 seconds before printing a single line`,
 symptom:`$ ./gradlew help
Configuration on demand is not enabled.
[19.2 s pause before :help executes]
Build Scan: Configuration phase = 18.8 s, Execution phase = 0.09 s`,
 file:`build-logic/src/main/kotlin/acme.audit.gradle.kts`,lang:`java`,code:`// Runs on every module during Configuration phase
tasks.create("printDeps") { // look here: eager task + eager configuration resolution
    val jars = configurations.getByName("runtimeClasspath").files
    doLast { println("Resolved " + jars.size + " jars") }
}`,
 opts:[
  "The Gradle Wrapper is re-downloading Gradle 8.10.2 on every invocation",
  "tasks.create resolves runtimeClasspath eagerly during Configuration",
  "The help task must compile all 35 subprojects before printing command usage",
  "org.gradle.parallel=true slows down help by spawning 35 daemon processes"
 ],ans:1,
 exp:`Evaluating configurations.getByName("runtimeClasspath").files inside tasks.create forces dependency resolution across every module during Configuration—even for ./gradlew help. Use tasks.register and pass the FileCollection lazily as a task @InputFiles property.`},

{id:'gradle-d-02',title:`A one-line comment edit in buildSrc triggers a full 12-minute rebuild`,
 symptom:`Modified: buildSrc/src/main/kotlin/CheckstyleRules.kt (comment only)
> Task :ledger-api:compileJava (cache miss: task implementation classloader changed)
> Task :ledger-domain:compileJava (cache miss: task implementation classloader changed)
35/35 modules recompiled and re-tested despite zero Java changes`,
 file:`buildSrc/src/main/kotlin/CheckstyleRules.kt`,lang:`java`,code:`// look here: buildSrc is on the root buildscript classpath of EVERY subproject
object CheckstyleRules {
    // Updated comment on max line length policy
    const val MAX_LINE_LENGTH = 120
}`,
 opts:[
  "Kotlin DSL plugins cannot participate in incremental builds or Build Cache",
  "Comments in Kotlin files are hashed into every Java class's ABI fingerprint",
  "Gradle automatically runs clean whenever any .kt file changes in a repo",
  "buildSrc is added to every subproject's classpath, busting all task caches"
 ],ans:3,
 exp:`Because Gradle puts buildSrc on the buildscript classpath of all subprojects, any recompilation of buildSrc changes the task implementation classloader hash everywhere. Move convention plugins into modular included builds under build-logic/.`},

{id:'gradle-d-03',title:`Downstream :ledger-app fails to compile with "cannot find symbol: Money"`,
 symptom:`> Task :ledger-app:compileJava FAILED
LedgerController.java:14: error: cannot find symbol
    Money balance = ledgerService.currentBalance(accountId);
    ^
  symbol:   class Money`,
 file:`ledger-domain/build.gradle.kts`,lang:`java`,code:`plugins { id("acme.java-library") }
dependencies {
    implementation(project(":ledger-api")) // look here: Money is returned by LedgerService
    implementation(libs.slf4j.api)
}`,
 opts:[
  ":ledger-domain declared :ledger-api as implementation despite exposing Money",
  "Money is missing a public no-arg constructor required by the java-library plugin",
  ":ledger-app needs to declare :ledger-domain using runtimeOnly instead of api",
  "Gradle compile avoidance accidentally deleted Money.class from the build cache"
 ],ans:0,
 exp:`Because :ledger-domain exposes Money in a public method signature of LedgerService, :ledger-api is part of :ledger-domain's ABI and must be declared with api(project(":ledger-api")).`},

{id:'gradle-d-04',title:`Remote Build Cache hit rate is 0% between CI and developer laptops`,
 symptom:`CI pushed :ledger-app:generateManifest (key: 4f8a21...)
Laptop ran :ledger-app:generateManifest -> CACHE MISS (key: 9c1b77...)
Build Scan Input Comparison: property 'templateFiles' and output file differed`,
 file:`build-logic/src/main/kotlin/GenerateManifestTask.kt`,lang:`java`,code:`@CacheableTask
abstract class GenerateManifestTask : DefaultTask() {
    @get:InputFiles // look here: default sensitivity is ABSOLUTE path + clock in output
    abstract val templateFiles: ConfigurableFileCollection
    @get:OutputFile abstract val manifest: RegularFileProperty
    @TaskAction fun run() {
        manifest.get().asFile.writeText("generated=" + java.time.Instant.now())
    }
}`,
 opts:[
  "HTTP Remote Build Cache only supports compileJava and test tasks, not custom tasks",
  "macOS and Linux JVMs produce incompatible SHA-256 hashes for UTF-8 strings",
  "Absolute input paths and an Instant.now() timestamp make every cache key unique",
  "Developer workstations must set isPush = true before they can read remote keys"
 ],ans:2,
 exp:`Default @InputFiles uses PathSensitivity.ABSOLUTE (/home/ci/... != /Users/dev/...), and Instant.now() makes the output non-deterministic. Add @PathSensitive(PathSensitivity.RELATIVE) and remove volatile timestamps.`},

{id:'gradle-d-05',title:`Enabling Configuration Cache crashes with "cannot serialize Project"`,
 symptom:`> Task :ledger-app:tagArtifact FAILED
1 problem was found storing the configuration cache:
- Task ':ledger-app:tagArtifact' of type 'org.gradle.api.DefaultTask':
  cannot serialize object of type 'org.gradle.api.internal.project.DefaultProject'`,
 file:`ledger-app/build.gradle.kts`,lang:`java`,code:`tasks.register("tagArtifact") {
    doLast {
        // look here: referencing project inside execution action
        val tag = project.name + "-" + project.version
        project.file("build/tag.txt").writeText(tag)
    }
}`,
 opts:[
  "doLast captures the live Project object instead of plain values or Providers",
  "DefaultTask does not support doLast blocks when Configuration Cache is enabled",
  "String concatenation with + is forbidden inside Kotlin DSL build scripts",
  "project.version can only be read inside settings.gradle.kts during Initialization"
 ],ans:0,
 exp:`Configuration Cache serializes tasks without the Project graph. Capture val tag = "\${project.name}-\${project.version}" and val outFile = layout.buildDirectory.file("tag.txt") outside doLast (or write a typed DefaultTask).`},

{id:'gradle-d-06',title:`Build passes on CI (JDK 21) but fails on a laptop running JDK 17`,
 symptom:`$ ./gradlew :ledger-domain:compileJava
> Task :ledger-domain:compileJava FAILED
error: invalid target release: 21
  (Daemon JVM: OpenJDK 17.0.12 at /Library/Java/JavaVirtualMachines/temurin-17)`,
 file:`build-logic/src/main/kotlin/acme.java-common.gradle.kts`,lang:`java`,code:`plugins { java }
java {
    sourceCompatibility = JavaVersion.VERSION_21 // look here: uses host JAVA_HOME javac
    targetCompatibility = JavaVersion.VERSION_21
}`,
 opts:[
  "Gradle 8.10 cannot run its own Daemon on JDK 17 under any circumstances",
  "targetCompatibility must be written inside settings.gradle.kts, not a plugin",
  "Without a Java Toolchain, Gradle invoked host JDK 17 javac directly",
  "OpenJDK 17 requires --enable-preview to compile Java 21 target bytecode"
 ],ans:2,
 exp:`sourceCompatibility/targetCompatibility only pass flags to the daemon's JDK. Declare java { toolchain { languageVersion = JavaLanguageVersion.of(21) } } with the Foojay resolver plugin so Gradle provisions and runs JDK 21.`},

{id:'gradle-d-07',title:`Two code generators disable Build Cache with "overlapping outputs"`,
 symptom:`> Task :ledger-api:generateSchemas (caching disabled: overlapping outputs detected)
> Task :ledger-api:generateModels (caching disabled: overlapping outputs detected)
Both tasks re-execute on every build even when inputs are untouched`,
 file:`ledger-api/build.gradle.kts`,lang:`java`,code:`tasks.register<GenSchemasTask>("generateSchemas") {
    outputDir.set(layout.buildDirectory.dir("generated/sources")) // look here: shared dir
}
tasks.register<GenModelsTask>("generateModels") {
    outputDir.set(layout.buildDirectory.dir("generated/sources"))
}`,
 opts:[
  "Two custom tasks cannot both register outputs inside the build/ directory",
  "Both tasks write to the exact same outputDir, causing overlapping outputs",
  "Generated Java files must be placed under src/main/java to enable caching",
  "Gradle disables caching whenever two tasks run in parallel in one subproject"
 ],ans:1,
 exp:`When two tasks share an output directory, Gradle cannot know which task owns which file, so it disables caching and breaks incremental checks. Give each task its own isolated subdirectory (generated/sources/schemas and generated/sources/models).`},

{id:'gradle-d-08',title:`Upgrading an internal utility library recompiles all 28 downstream modules`,
 symptom:`Changed: libs.versions.toml -> guava = "33.3.0-jre" to "33.3.1-jre"
Expected: only :ledger-domain recompiles
Actual: 28 downstream services recompile and miss compileJava cache`,
 file:`ledger-domain/build.gradle.kts`,lang:`java`,code:`plugins { id("acme.java-library") }
dependencies {
    api(project(":ledger-api"))
    api(libs.guava) // look here: exposed on every consumer's compileClasspath
    api(libs.slf4j.api)
}`,
 opts:[
  "Version Catalog edits always force clean recompilation of every subproject",
  "Guava JARs lack module-info.java so Gradle cannot compute ABI fingerprints",
  "Gradle compile avoidance is disabled whenever libs.versions.toml is used",
  "Declaring Guava with api put it on all 28 consumers' compile classpaths"
 ],ans:3,
 exp:`Using api for internal dependencies places Guava onto every downstream module's compileClasspath, so changing Guava's ABI forces every downstream consumer to recompile. Switch internal dependencies to implementation.`},

{id:'gradle-d-09',title:`Green unit tests, then NoSuchMethodError in production JSON parsing`,
 symptom:`java.lang.NoSuchMethodError: 'com.fasterxml.jackson.core.StreamReadConstraints...'
  at com.fasterxml.jackson.databind.ObjectMapper.readValue(...)
dependencyInsight: jackson-databind 2.17.2, jackson-core 2.14.1`,
 file:`ledger-app/build.gradle.kts`,lang:`java`,code:`dependencies {
    // look here: no BOM/platform aligning the Jackson artifact family
    implementation("com.fasterxml.jackson.core:jackson-databind:2.17.2")
    implementation("com.partner:legacy-client:2.1.0") // pulls jackson-core 2.14.1
}`,
 opts:[
  "Gradle refuses to upgrade transitive dependencies unless --refresh-dependencies runs",
  "No BOM aligned the Jackson family, leaving databind 2.17.2 with older core",
  "implementation dependencies are not checked for binary compatibility by javac",
  "The Java Toolchain downgraded jackson-core automatically to match Java 17"
 ],ans:1,
 exp:`Without a BOM (platform(libs.jackson.bom) inside :bom), jackson-core and jackson-databind are resolved independently, allowing mismatched minor versions on the runtime classpath.`},

{id:'gradle-d-10',title:`App compiles cleanly and tests pass, then crashes on startup with ClassNotFoundException`,
 symptom:`$ java -jar ledger-app.jar
Exception in thread "main" java.lang.NoClassDefFoundError: org/slf4j/LoggerFactory
  at com.acme.ledger.app.LedgerApplication.main(LedgerApplication.java:12)`,
 file:`ledger-app/build.gradle.kts`,lang:`java`,code:`dependencies {
    implementation(project(":ledger-domain"))
    compileOnly(libs.slf4j.api) // look here: omitted from runtimeClasspath!
    testImplementation(libs.bundles.testing)
}`,
 opts:[
  "compileOnly makes SLF4J available to javac but excludes it at runtime",
  "SLF4J requires api instead of implementation inside application modules",
  "The application plugin strips all third-party libraries unless bundled in buildSrc",
  "NoClassDefFoundError means the Java Toolchain version did not match the JAR"
 ],ans:0,
 exp:`compileOnly is strictly for compile-time-only dependencies (like annotation definitions or container-provided APIs). Libraries required when the JVM executes must use implementation (or runtimeOnly for service-loaded backends).`}
];
