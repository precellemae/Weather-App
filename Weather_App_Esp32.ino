#include <WiFi.h>
#include <Firebase_ESP_Client.h>
#include "addons/TokenHelper.h"
#include "addons/RTDBHelper.h"
#include <DHT.h>

#define WIFI_SSID ""
#define WIFI_PASSWORD ""
#define API_KEY ""
#define DATABASE_URL ""

// The ssid, password, apikey, database url, Ill put later on

#define DHTPIN 4
#define DHTTYPE DHT11

DHT dht(DHTPIN, DHTTYPE);

FirebaseData fbdo;
FirebaseAuth auth;
FirebaseConfig config;

unsigned long sendDataPrevMillis = 0;
bool signupOK = false;

void setup() {
  Serial.begin(115200);
  dht.begin();  // Initialize DHT11

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);  // Fixed: was "Wifi"
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    delay(300);
  }
  Serial.println();
  Serial.print("Connected with IP: ");
  Serial.println(WiFi.localIP());
  Serial.println();

  config.api_key = API_KEY;           // Fixed: was api_Key
  config.database_url = DATABASE_URL;

  if (Firebase.signUp(&config, &auth, "", "")) {
    Serial.println("signUp OK");
    signupOK = true;
  } else {
    Serial.printf("%s\n", config.signer.signupError.message.c_str());  // Fixed: was /n
  }

  config.token_status_callback = tokenStatusCallback;  // Fixed: was tokenStatusCallBack
  Firebase.begin(&config, &auth);
  Firebase.reconnectWiFi(true);  // Fixed: was reconnectWifi
}

void loop() {
  if (Firebase.ready() && signupOK && (millis() - sendDataPrevMillis > 5000 || sendDataPrevMillis == 0)) {
    sendDataPrevMillis = millis();

    float temperature = dht.readTemperature();   // Celsius
    float humidity = dht.readHumidity();

    // Check if readings are valid
    if (isnan(temperature) || isnan(humidity)) {
      Serial.println("Failed to read from DHT11!");
      return;
    }

    Serial.printf("Temperature: %.2f °C | Humidity: %.2f %%\n", temperature, humidity);

    // Send Temperature to Firebase
    if (Firebase.RTDB.setFloat(&fbdo, "weather/temperature", temperature)) {
      Serial.println("Temperature sent: OK");
    } else {
      Serial.println("Temperature failed: " + fbdo.errorReason());
    }

    // Send Humidity to Firebase
    if (Firebase.RTDB.setFloat(&fbdo, "weather/humidity", humidity)) {
      Serial.println("Humidity sent: OK");
    } else {
      Serial.println("Humidity failed: " + fbdo.errorReason());
    }
  }
}