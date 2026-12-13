Pod::Spec.new do |s|
  s.name           = 'MathFactsDiagnostics'
  s.version        = '0.1.0'
  s.summary        = 'Math Facts next-launch diagnostics reader (local module, no network)'
  s.description    = 'Reads MetricKit diagnostic payloads, a clean-exit marker, Info.plist drift and build provenance on the next launch (PLAN 6.13).'
  s.author         = 'Math Facts'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MetricKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
