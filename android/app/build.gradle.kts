import java.util.Base64

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

val releaseStoreFile = providers.environmentVariable("APES_ANDROID_KEYSTORE_PATH").orNull
val releaseStorePassword = providers.environmentVariable("APES_ANDROID_KEYSTORE_PASSWORD").orNull
val releaseKeyAlias = providers.environmentVariable("APES_ANDROID_KEY_ALIAS").orNull
val releaseKeyPassword = providers.environmentVariable("APES_ANDROID_KEY_PASSWORD").orNull

android {
    namespace = "com.apesone.mobile"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.apesone.mobile"
        minSdk = 26
        targetSdk = 35
        versionCode = 12
        versionName = "1.0.11"
    }

    signingConfigs {
        create("release") {
            if (
                !releaseStoreFile.isNullOrBlank() &&
                !releaseStorePassword.isNullOrBlank() &&
                !releaseKeyAlias.isNullOrBlank() &&
                !releaseKeyPassword.isNullOrBlank()
            ) {
                storeFile = file(releaseStoreFile)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        getByName("debug")
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }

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

tasks.configureEach {
    if (
        (name.startsWith("generate") && name.endsWith("Resources")) ||
        name.startsWith("merge") ||
        name.startsWith("process")
    ) {
        dependsOn(materializeApesRingtone)
    }
}
