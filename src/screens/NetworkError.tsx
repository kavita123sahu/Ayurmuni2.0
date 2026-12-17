import React, { useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    StatusBar,
    ImageBackground,
    Image,
    ActivityIndicator,
} from 'react-native';
import { Images } from '../common/Images';
import { Colors } from '../common/Colors';
import { Fonts } from '../common/Fonts';
import { refreshNetworkStatus } from '../hooks/useDebaunce';

interface NetworkErrorProps {
    onRetry?: () => void;
}

const NetworkError: React.FC<NetworkErrorProps> = ({ onRetry }) => {
    const [checking, setChecking] = useState(false);

    const handleRetry = async () => {
        setChecking(true);
        try {
            const online = await refreshNetworkStatus();
            if (online) {
                onRetry?.();
            }
        } finally {
            setChecking(false);
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor="#ffffff" />

            <View style={styles.topSection}>
                <Image source={Images.networkissue} resizeMode='cover' style={{ height: 150, tintColor: Colors.primaryColor, width: 150 }} />
            </View>

            <ImageBackground
                source={Images.BackgroundImage}
                style={styles.bottomSection}>
                <View style={styles.contentContainer}>
                    <Text style={styles.title}>No Internet Connection</Text>
                    <Text style={styles.description}>
                        We are unable to service your network request as{'\n'}you are currently offline.
                    </Text>
                </View>

                <View style={styles.buttonStyle}>
                    <TouchableOpacity
                        style={styles.goBackButton}
                        onPress={handleRetry}
                        disabled={checking}
                        activeOpacity={0.85}
                    >
                        {checking ? (
                            <ActivityIndicator color={Colors.primaryColor} />
                        ) : (
                            <Text style={styles.buttonText}>Try again</Text>
                        )}
                    </TouchableOpacity>
                </View>
            </ImageBackground>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#ffffff' },
    topSection: { flex: 1, backgroundColor: '#ffffff', justifyContent: 'center', alignItems: 'center', paddingTop: 50 },
    bottomSection: { minHeight: 400 },
    contentContainer: { paddingTop: 70, paddingHorizontal: 20, alignItems: 'center' },
    title: { fontSize: 22, fontFamily: Fonts.PoppinsMedium, color: Colors.textColor, marginBottom: 16, textAlign: 'center' },
    description: { fontSize: 14, color: Colors.textColor, textAlign: 'center', lineHeight: 18, marginBottom: 40, maxWidth: 400 },
    buttonStyle: { borderRadius: 10, top: 50, bottom: 50, paddingHorizontal: 20 },
    goBackButton: { backgroundColor: '#ffffff', paddingVertical: 14, paddingHorizontal: 20, borderRadius: 10, top: 12, bottom: 12, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowRadius: 6, elevation: 5, minHeight: 48 },
    buttonText: { fontSize: 14, fontFamily: Fonts.PoppinsSemiBold, color: Colors.primaryColor }
});

export default NetworkError;
