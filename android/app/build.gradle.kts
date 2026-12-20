import java.util.Base64

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

android {
    namespace = "com.apesone.mobile"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.apesone.mobile"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "1.0.2"
    }

    // Compile Java and Kotlin to the same bytecode level.
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }

    // Keep the encoded source out of Android resources; Gradle decodes it into the MP3 resource.
    sourceSets.getByName("main").res.exclude("**/*.b64")
}

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
}

val materializeApesRingtone by tasks.registering {
    val encoded = file("ringtone-source/apes_messenger_ringtone.mp3.b64")
    val output = file("src/main/res/raw/apes_messenger_ringtone.mp3")
    inputs.file(encoded)
    outputs.file(output)
    doLast {
        output.parentFile.mkdirs()
        output.writeBytes(Base64.getMimeDecoder().decode(encoded.readText()))
    }
}

// The generated MP3 is placed in the Android resource source set. Ensure it exists
// before AGP scans/generates resources as well as before merge/process tasks.
tasks.configureEach {
    if (
        (name.startsWith("generate") && name.endsWith("Resources")) ||
        name.startsWith("merge") ||
        name.startsWith("process")
    ) {
        dependsOn(materializeApesRingtone)
    }
}
