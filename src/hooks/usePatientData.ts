import {
    useCallback,
    useEffect,
    useState,
} from 'react';
import * as _PATIENT_SERVICES from '../services/PatientServices';
import { Utils } from '../common/Utils';
import *as _PROFILE_SERVICES from '../services/ProfileServices';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { AddMedicalRecord } from '../services/PatientServices';
import {
    launchCamera,
} from 'react-native-image-picker';
import { Alert, PermissionsAndroid, Platform } from 'react-native';
import { extractUploadUrl } from '../utils/reviewUtils';
import { findPatientForCustomer } from '../services/PayerDetails';

/** DoctorSlot / medical record uploads — max 5 MB per file. */
export const MEDICAL_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

const isWithinUploadLimit = (size?: number | null) =>
    size == null || !Number.isFinite(size) || size <= MEDICAL_UPLOAD_MAX_BYTES;

const showUploadSizeLimitAlert = () => {
    Alert.alert(
        'File too large',
        'Please upload a file up to 5 MB. Choose a smaller photo or PDF and try again.',
    );
};

const requestCameraPermission = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true;
    try {
        const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.CAMERA,
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
        return false;
    }
};

export const usePatientData = () => {

    const [loading, setLoading] =
        useState(true);

    const [refreshing, setRefreshing] =
        useState(false);

    const [patients, setPatients] =
        useState<any[]>([]);

    const [selectedPatient, setSelectedPatient] =
        useState<any>(null);

    const fetchPatients =
        useCallback(async () => {

            try {

                setLoading(true);

                const response =
                    await _PATIENT_SERVICES.getPatientList();

                console.log('patient_list_response', response);

                const data = response?.data?.results || [];

                setPatients(data);

                const user: any = (await Utils.getData('_USER_INFO')) || {};
                const customerId = String(user?.customer_id ?? user?.id ?? '').trim();
                setSelectedPatient(findPatientForCustomer(data, customerId));

                return data as any[];

            } catch (error) {

                console.log(
                    'PATIENT LIST ERROR ===>',
                    error,
                );
                return [] as any[];

            } finally {

                setLoading(false);
                setRefreshing(false);

            }

        }, []);

    useEffect(() => {

        fetchPatients();

    }, [fetchPatients]);

    const onRefresh =
        useCallback(() => {

            setRefreshing(true);

            fetchPatients();

        }, [fetchPatients]);

    const switchPatient =
        async (
            patientId: string,
        ): Promise<boolean> => {

            try {

                const resposne = await _PATIENT_SERVICES.PatientSwitch(
                    patientId,
                );

                console.log('switch_patient_response', resposne);

                if (resposne?.success === false) {
                    return false;
                }

                const JSONDATA = resposne?.data ?? resposne;

                console.log('switch_patient_json', JSONDATA);

                if (JSONDATA?.user_id) {
                    await Utils.storeData('_USER_ID', JSONDATA.user_id);
                }
                if (JSONDATA?.access) {
                    await Utils.storeData('_TOKEN', JSONDATA.access);
                }
                if (JSONDATA?.refresh) {
                    await Utils.storeData('_REFRESH_TOKEN', JSONDATA.refresh);
                }

                await fetchPatients();
                return true;

            } catch (error) {

                console.log(
                    'SWITCH PATIENT ERROR ===>',
                    error,
                );
                return false;

            }
        };

    return {
        loading,
        refreshing,
        patients,
        selectedPatient,
        fetchPatients,
        onRefresh,
        switchPatient,
    };
};

export const usePatientForm = (
    patientId?: string,
) => {

    const [loading, setLoading] =
        useState(false);

    const [patientData, setPatientData] =
        useState<any>(null);

    const getPatientDetail =
        async () => {

            if (!patientId) {
                return;
            }

            try {

                setLoading(true);

                const response =
                    await _PATIENT_SERVICES.GetPatientById(
                        patientId,
                    );
                console.log('patient_detail_response', response);

                setPatientData(
                    response?.data || null,
                );

            } catch (error) {

                console.log(
                    'PATIENT DETAIL ERROR',
                    error,
                );

            } finally {

                setLoading(false);

            }
        };

    useEffect(() => {
        getPatientDetail();
    }, [patientId]);

    return {
        loading,
        patientData,
        getPatientDetail,
    };
};

export const uploadImage = async (
    image: any,
    dir = 'customer_avatar',
) => {
    const formData =
        new FormData();

    formData.append(
        'image',
        {
            uri: image.uri,
            type:
                image.type ||
                'image/jpeg',
            name:
                image.fileName ||
                `image_${Date.now()}.jpg`,
        } as any,
    );

    formData.append('dir', dir);
    console.log('_PROFILE_SERVICES.UploadProfilePhoto =>', _PROFILE_SERVICES.UploadProfilePhoto);

    const response =
        await _PROFILE_SERVICES.UploadProfilePhoto(
            formData,
        );

    return response;
};

export const useMedicalRecord = () => {

    const [loading, setLoading] =
        useState(true);

    const [refreshing, setRefreshing] =
        useState(false);

    const [patientsRecord, setPatientRecord] =
        useState<any[]>([]);

    const [patientsList, setPatientList] =
        useState<any[]>([]);

    const fetchPatientsRecord =
        useCallback(async () => {

            try {

                setLoading(true);

                const response = await _PATIENT_SERVICES.getAllMedicalRecord();

                console.log('patinerecordsssfetchhh', response);

                const data = response?.data || [];

                setPatientRecord(data);

            } catch (error) {

                console.log(
                    'PATIENT LIST ERROR ===>',
                    error,
                );

            } finally {

                setLoading(false);
                setRefreshing(false);

            }

        }, []);

    const fetchPatientData =
        useCallback(async () => {

            try {

                setLoading(true);

                const response = await _PATIENT_SERVICES.getPatientList();
                const data = response?.data?.results || [];
                const user: any = (await Utils.getData('_USER_INFO')) || {};
                const customerId = String(user?.customer_id ?? user?.id ?? '').trim();
                const matched = findPatientForCustomer(data, customerId);

                setPatientList(matched);

            } catch (error) {

                console.log(
                    'PATIENT LIST ERROR ===>',
                    error,
                );

            } finally {

                setLoading(false);
                setRefreshing(false);

            }

        }, []);

    useEffect(() => {

        fetchPatientsRecord();
        fetchPatientData();

    }, [fetchPatientsRecord, fetchPatientData]);

    const onRefresh =
        useCallback(() => {

            setRefreshing(true);

            fetchPatientsRecord();

        }, [fetchPatientsRecord]);

    return {
        loading,
        refreshing,
        patientsRecord,
        patientsList,
        fetchPatientsRecord,
        onRefresh,
    };
};

export const useMedicalUpload = (
    fetchPatientsRecord?: () => void,
    onRecordSelected?: (recordId: string) => void,
) => {
    console.log("fetchpatienreocud, onrecorded", fetchPatientsRecord, onRecordSelected);

    const [uploading, setUploading] = useState(false);
    const [pickedFile, setPickedFile] = useState<any>(null);
    const [modalVisible, setModalVisible] = useState(false);

    const selectFile = async () => {
        try {
            const result = await pick({
                mode: 'import',
                allowMultiSelection: false,
                presentationStyle: 'fullScreen',
                type: [types.images, types.pdf],
            });

            const file = result?.[0];
            if (!file?.uri) return;

            if (!isWithinUploadLimit(file.size)) {
                showUploadSizeLimitAlert();
                return;
            }

            setPickedFile(file);
            setModalVisible(true);
        } catch (error) {
            if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) {
                return;
            }
            console.log('PICK FILE ERROR =>', error);
            Alert.alert('Could not open files', 'Please try again.');
        }
    };

    const CameraUpload = async () => {
        try {
            const hasPermission = await requestCameraPermission();
            if (!hasPermission) {
                Alert.alert(
                    'Camera permission needed',
                    'Please allow camera access to take a prescription photo.',
                );
                return;
            }

            const result = await launchCamera({
                mediaType: 'photo',
                quality: 0.8,
                saveToPhotos: false,
                cameraType: 'back',
                includeBase64: false,
            });

            if (result.didCancel) return;

            if (result.errorCode) {
                console.log('CAMERA ERROR =>', result.errorCode, result.errorMessage);
                Alert.alert(
                    'Camera unavailable',
                    result.errorMessage || 'Could not open the camera. Please try again.',
                );
                return;
            }

            const file = result.assets?.[0];
            if (!file?.uri) return;

            if (!isWithinUploadLimit(file.fileSize)) {
                showUploadSizeLimitAlert();
                return;
            }

            setPickedFile({
                uri: file.uri,
                name: file.fileName || `photo_${Date.now()}.jpg`,
                type: file.type || 'image/jpeg',
                size: file.fileSize ?? null,
            });
            setModalVisible(true);
        } catch (error) {
            console.log('CAMERA ERROR =>', error);
            Alert.alert('Camera error', 'Could not open the camera. Please try again.');
        }
    };

    // Modal ke Submit button se ye call hoga
    const submitRecord = async (payload: {
        description: string;
        medical_record_type: string;
    }) => {
        if (!pickedFile) return;

        try {
            setUploading(true);

            // 1. Upload Image
            const formData = new FormData();
            formData.append('image', {
                uri: pickedFile.uri,
                name: pickedFile.name,
                type: pickedFile.type,
            } as any);
            formData.append('dir', 'customer_avatar');

            console.log('_PROFILE_SERVICES.UploadProfilePhoto2222 =>', _PROFILE_SERVICES.UploadProfilePhoto);

            const uploadResponse = await _PROFILE_SERVICES.UploadProfilePhoto(formData);
            const fileUrl = extractUploadUrl(uploadResponse);

            // 2. Add Medical Record
            const recordResponse = await AddMedicalRecord({
                medical_record_type: payload.medical_record_type,
                file_type: pickedFile.type?.includes('pdf') ? 'pdf' : 'image',
                description: payload.description,
                file_url: fileUrl,
            });

            const recordId = recordResponse?.data?.id;

            if (recordId) {
                onRecordSelected?.(recordId);
            }

            // 3. Refresh List
            await fetchPatientsRecord?.();

            // 4. Close Modal
            setModalVisible(false);
            setPickedFile(null);

        } catch (error) {
            console.log('UPLOAD ERROR =>', error);
        } finally {
            setUploading(false);
        }
    };

    const closeUploadModal = () => {
        if (uploading) return;
        setModalVisible(false);
        setPickedFile(null);
    };

    const removeFile = async (recordId: string) => {
        try {
            setUploading(true);
            await _PATIENT_SERVICES.deleteMedicalRecord(recordId);
            await fetchPatientsRecord?.();
        } catch (error) {
            console.log('REMOVE FILE ERROR =>', error);
        } finally {
            setUploading(false);
        }
    };

    return {
        uploading,
        pickedFile,
        modalVisible,
        selectFile,
        CameraUpload,
        removeFile,
        submitRecord,
        closeUploadModal,
    };
};